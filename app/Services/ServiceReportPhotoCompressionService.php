<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\ServiceReportAttachment;
use App\Models\User;
use GdImage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class ServiceReportPhotoCompressionService
{
    private const MAX_BYTES = 12 * 1024 * 1024;
    private const MAX_PIXELS = 40000000;

    public function __construct(private readonly ServiceReportCreationService $creation) {}

    /**
     * Storage maintenance is separate from report editing. Only the planner
     * can manually compress photographs from approved reports.
     */
    public function canCompress(User $actor, ServiceReport $report, ServiceReportAttachment $photo): bool
    {
        return $this->creation->role($actor) === 'project_planner'
            && $report->isApproved()
            && (int) $photo->service_report_id === (int) $report->id
            && (int) $photo->revision <= (int) $report->revision
            && $photo->disk === 'local'
            && $photo->canBeCompressed();
    }

    /**
     * Call from an authorized, explicitly confirmed POST request.
     * Keeps the evidence ID, report, captions, and review snapshots intact.
     * Never replaces a signature or an original document.
     */
    public function compress(
        User $actor,
        ServiceReport $initial,
        int $attachmentId,
        int $expectedRevision,
    ): array {
        $this->creation->authorizeView($actor, $initial);
        abort_unless($this->creation->role($actor) === 'project_planner', 403);

        if (! extension_loaded('gd') || ! function_exists('imagecreatefromstring')) {
            $this->fail('Enable the PHP GD extension before compressing photos.');
        }

        // The cleanup below must run after the actual database commit.
        if (DB::transactionLevel() !== 0) {
            throw new \LogicException('Photo compression must own its database transaction.');
        }

        $disk = Storage::disk('local');
        $newPath = null;
        $oldPath = null;

        try {
            // Use the same project -> report -> attachment lock order as other
            // service-report operations. No automatic retry for storage writes.
            $result = DB::transaction(function () use (
                $actor, $initial, $attachmentId, $expectedRevision, $disk, &$newPath, &$oldPath
            ) {
                Project::query()->whereKey($initial->project_id)->lockForUpdate()->firstOrFail();
                $report = ServiceReport::query()->where('project_id', $initial->project_id)
                    ->lockForUpdate()->findOrFail($initial->id);
                $this->creation->authorizeView($actor, $report);

                $photo = $report->attachments()->lockForUpdate()->findOrFail($attachmentId);
                if ((int) $report->revision !== $expectedRevision) {
                    $this->fail('The report revision changed. Refresh and try again.');
                }
                if (! $this->canCompress($actor, $report, $photo)) {
                    $this->fail('Only uncompressed photos at least three months old on approved reports can be compressed.');
                }

                $oldPath = $photo->file_path;
                $bytes = $this->readPhoto($oldPath);
                $info = @getimagesizefromstring($bytes);
                if (! $info || ($info['mime'] ?? null) !== $photo->mime_type
                    || $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > self::MAX_PIXELS) {
                    $this->fail('The original photograph format or dimensions are invalid.');
                }

                $this->checkMemory($info[0], $info[1], strlen($bytes));
                $image = @imagecreatefromstring($bytes);
                if (! $image instanceof GdImage) {
                    $this->fail('The original photo could not be decoded.');
                }

                try {
                    if ($photo->mime_type === 'image/jpeg') {
                        $image = $this->orientJpeg($image, $disk->path($oldPath));
                    }

                    // Preserve the full image resolution. JPEG/WebP use quality
                    // 88; PNG is lossless. Do not resize operational evidence.
                    if (in_array($photo->mime_type, ['image/png', 'image/webp'], true)) {
                        imagealphablending($image, false);
                        imagesavealpha($image, true);
                    }
                    $compressed = $this->encode($image, $photo->mime_type);
                } finally {
                }

                $size = strlen($compressed);
                $originalSize = strlen($bytes);
                $newInfo = @getimagesizefromstring($compressed);

                if (! $newInfo || ($newInfo['mime'] ?? null) !== $photo->mime_type) {
                    $this->fail('The compressed photo could not be verified.');
                }
                if ($size >= $originalSize) {
                    $this->fail('This photograph is already efficiently encoded. The original was retained.');
                }

                $extension = match ($photo->mime_type) {
                    'image/jpeg' => 'jpg',
                    'image/png' => 'png',
                    'image/webp' => 'webp',
                };
                $newPath = 'service-reports/'.$report->id.'/revision-'.$photo->revision
                    .'/'.Str::uuid().'-compressed.'.$extension;

                // Write a separate file first. Do not overwrite the original
                // until the database points to a verified replacement.
                if (! $disk->put($newPath, $compressed) || $disk->size($newPath) !== $size) {
                    $this->fail('The compressed photo could not be stored. The original was retained.');
                }

                $photo->forceFill([
                    'file_path' => $newPath,
                    'file_size' => $size,
                    'image_width' => $newInfo[0],
                    'image_height' => $newInfo[1],
                    'original_file_size' => $originalSize,
                    'is_compressed' => true,
                    'compressed_at' => now(),
                    'compressed_by' => $actor->id,
                ])->save();

                return [
                    'attachment_id' => $photo->id,
                    'original_file_size' => $originalSize,
                    'file_size' => $size,
                    'saved_bytes' => $originalSize - $size,
                    'compression_percentage' => $photo->compressionPercentage(),
                    'compressed_at' => $photo->compressed_at?->toIso8601String(),
                    'original_removed' => false,
                ];
            });
        } catch (Throwable $exception) {
            // If a commit's outcome is uncertain, never delete a file that
            // could already be referenced by a committed attachment.
            if ($newPath !== null) {
                $this->removeIfUnreferenced($newPath);
            }
            throw $exception;
        }

        // Historical submissions reference attachment IDs, not disk paths.
        // The new bytes are already committed; only now reclaim original space.
        $result['original_removed'] = $oldPath !== null && $this->removeIfUnreferenced($oldPath);

        return $result;
    }

    private function readPhoto(string $path): string
    {
        $stream = Storage::disk('local')->readStream($path);
        if (! is_resource($stream)) {
            $this->fail('The original photograph cannot be read.');
        }

        try {
            $bytes = stream_get_contents($stream, self::MAX_BYTES + 1);
        } finally {
            fclose($stream);
        }

        if ($bytes === false || $bytes === '' || strlen($bytes) > self::MAX_BYTES) {
            $this->fail('The original photograph exceeds the supported size.');
        }

        return $bytes;
    }

    private function checkMemory(int $width, int $height, int $bytes): void
    {
        $limit = trim((string) ini_get('memory_limit'));
        if ($limit === '-1') {
            return;
        }
        $suffix = strtolower(substr($limit, -1));
        $multiplier = match ($suffix) {
            'g' => 1024 ** 3,
            'm' => 1024 ** 2,
            'k' => 1024,
            default => 1,
        };
        $available = (float) $limit * $multiplier - memory_get_usage(true);
        // Conservative working allocation, including orientation rotation.
        if ($available < $width * $height * 12 + $bytes * 3 + 16 * 1024 * 1024) {
            $this->fail('Not enough PHP memory to safely compress this image. Ask the administrator to adjust the memory limit.');
        }
    }

    private function orientJpeg(GdImage $image, string $path): GdImage
    {
        if (! function_exists('exif_read_data')) {
            $this->fail('Enable the PHP EXIF extension to preserve JPEG photo orientation.');
        }

        $exif = @exif_read_data($path);
        $orientation = (int) ($exif['Orientation'] ?? 1);

        if (in_array($orientation, [2, 5, 7], true)) {
            if (! imageflip($image, IMG_FLIP_HORIZONTAL)) {
                $this->fail('JPEG orientation could not be preserved.');
            }
        } elseif ($orientation === 4) {
            if (! imageflip($image, IMG_FLIP_VERTICAL)) {
                $this->fail('JPEG orientation could not be preserved.');
            }
        }

        $angle = match ($orientation) {
            3 => 180,
            5, 8 => 90,
            6, 7 => -90,
            default => 0,
        };

        if ($angle === 0) {
            return $image;
        }

        $rotated = imagerotate($image, $angle, 0);
        if (! $rotated instanceof GdImage) {
            $this->fail('JPEG orientation could not be preserved.');
        }

        return $rotated;
    }

    private function encode(GdImage $image, string $mime): string
    {
        if ($mime === 'image/webp' && ! function_exists('imagewebp')) {
            $this->fail('This GD installation does not support WebP encoding.');
        }

        ob_start();
        try {
            $ok = match ($mime) {
                'image/jpeg' => imagejpeg($image, null, 88),
                'image/png' => imagepng($image, null, 9),
                'image/webp' => imagewebp($image, null, 88),
                default => false,
            };
            $buffer = ob_get_contents();
        } finally {
            ob_end_clean();
        }

        if (! $ok || ! is_string($buffer) || $buffer === '') {
            $this->fail('Photo encoding failed. The original was retained.');
        }

        return $buffer;
    }

    private function removeIfUnreferenced(string $path): bool
    {
        try {
            if (ServiceReportAttachment::withTrashed()->where('disk', 'local')
                ->where('file_path', $path)->exists()) {
                return false;
            }

            $disk = Storage::disk('local');
            return ! $disk->exists($path) || $disk->delete($path);
        } catch (Throwable $exception) {
            Log::warning('Service report compression cleanup could not be completed.', [
                'exception_type' => get_class($exception),
            ]);
            return false;
        }
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['attachment' => $message]);
    }
}
