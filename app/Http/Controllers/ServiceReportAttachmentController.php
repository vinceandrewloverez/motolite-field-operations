<?php

namespace App\Http\Controllers;

use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\ServiceReportAttachment;
use App\Models\User;
use App\Services\ServiceReportCreationService;
use App\Services\ServiceReportPhotoCompressionService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class ServiceReportAttachmentController extends Controller
{
    // Raster formats only. Never allow SVG or arbitrary image/* uploads.
    private const PHOTO_EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        'image/bmp' => 'bmp',
        'image/avif' => 'avif',
        'image/tiff' => 'tiff',
    ];

    private const MIME_ALIASES = [
        'image/x-ms-bmp' => 'image/bmp',
        'image/x-bmp' => 'image/bmp',
        'image/x-tiff' => 'image/tiff',
    ];

    public function __construct(private readonly ServiceReportCreationService $creation) {}

    public function store(Request $request, ServiceReport $serviceReport)
    {
        $actor = $this->actor($request, $serviceReport);
        $this->creation->authorizeEdit($actor, $serviceReport);
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'attachment_type' => ['required', Rule::in([
                ServiceReportAttachment::TYPE_PHOTO,
                ServiceReportAttachment::TYPE_DOCUMENT,
            ])],
            'file' => ['required', 'file', 'max:12288'],
            'caption' => ['nullable', 'string', 'max:500'],
        ]);
        $file = $request->file('file');
        $detectedMime = $file->getMimeType();
        $mime = self::MIME_ALIASES[$detectedMime] ?? $detectedMime;
        $type = $data['attachment_type'];
        $dimensions = null;

        if ($type === ServiceReportAttachment::TYPE_PHOTO) {
            if (! isset(self::PHOTO_EXTENSIONS[$mime])) {
                $this->fail('file', 'Select a JPEG, PNG, WebP, GIF, BMP, AVIF or TIFF image. HEIC/HEIF must be converted to JPEG or PNG first.');
            }
            // Check the actual image header independently of the filename and
            // the browser-provided MIME. Retain the original bytes unchanged.
            $dimensions = @getimagesize($file->getRealPath());
            $headerMime = $dimensions['mime'] ?? null;
            $headerMime = self::MIME_ALIASES[$headerMime] ?? $headerMime;
            if (! $dimensions || $headerMime !== $mime
                || $dimensions[0] < 1 || $dimensions[1] < 1
                || $dimensions[0] > 10000 || $dimensions[1] > 10000
                || $dimensions[0] * $dimensions[1] > 40000000) {
                $this->fail('file', 'Select a valid image no larger than 40 megapixels (10,000 pixels per side).');
            }
            $extension = self::PHOTO_EXTENSIONS[$mime];
        } else {
            if ($mime !== 'application/pdf') {
                $this->fail('file', 'Select a valid PDF document.');
            }
            $extension = 'pdf';
        }
        $storedPath = null;
        try {
            $this->locked($actor, $serviceReport, (int) $data['revision'],
                function (ServiceReport $report) use ($actor, $file, $data, $type, $mime, $extension, $dimensions, &$storedPath) {
                    $this->creation->authorizeEdit($actor, $report);
                    $storedPath = Storage::disk('local')->putFileAs(
                        'service-reports/'.$report->id.'/revision-'.$report->revision,
                        $file, (string) Str::uuid().'.'.$extension
                    );
                    if (! is_string($storedPath) || $storedPath === '') {
                        $this->fail('file', 'The attachment could not be saved.');
                    }
                    $attachment = new ServiceReportAttachment();
                    $attachment->forceFill([
                        'service_report_id' => $report->id,
                        'revision' => $report->revision,
                        'attachment_type' => $type,
                        'signature_role' => null,
                        'uploaded_by' => $actor->id,
                        'original_filename' => Str::limit(basename(str_replace('\\', '/', $file->getClientOriginalName())), 255, ''),
                        'disk' => 'local',
                        'file_path' => $storedPath,
                        'mime_type' => $mime,
                        'file_size' => $file->getSize(),
                        'caption' => $data['caption'] ?? null,
                        'sort_order' => (int) $report->attachments()->max('sort_order') + 1,
                        'image_width' => $dimensions[0] ?? null,
                        'image_height' => $dimensions[1] ?? null,
                    ])->save();
                });
        } catch (Throwable $e) {
            if (is_string($storedPath)) {
                Storage::disk('local')->delete($storedPath);
            }
            throw $e;
        }

        return redirect()->back()->with('success', 'Attachment uploaded.');
    }

    public function show(Request $request, ServiceReport $serviceReport, int $attachment)
    {
        return $this->serve($request, $serviceReport, $attachment, false);
    }

    public function download(Request $request, ServiceReport $serviceReport, int $attachment)
    {
        return $this->serve($request, $serviceReport, $attachment, true);
    }

    private function serve(Request $request, ServiceReport $report, int $id, bool $download)
    {
        $this->actor($request, $report);
        $attachment = $report->attachments()->withTrashed()->findOrFail($id);

        if ($attachment->trashed()) {
            // Deleted draft files are not publicly retrievable. Allow
            // authorized historical evidence only if a submission referenced it.
            $referenced = $report->reviewLogs()->submissions()->get()->contains(
                fn ($log) => collect($log->snapshot['attachments'] ?? [])->contains(
                    fn ($row) => (int) ($row['id'] ?? 0) === $id
                )
            );
            abort_unless($referenced, 404);
        }

        abort_unless($attachment->fileExists() && $attachment->disk === 'local', 404);
        $mime = $attachment->mime_type;
        abort_unless(isset(self::PHOTO_EXTENSIONS[$mime]) || $mime === 'application/pdf', 415);
        $name = Str::ascii($attachment->original_filename);
        $name = preg_replace('/[^A-Za-z0-9._ -]/', '_', $name) ?: 'attachment';
        $headers = [
            'Content-Type' => $mime,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ];
        $disk = Storage::disk('local');

        // Only server-generated signed PDFs may be opened inline. Uploaded
        // PDF documents remain download-only. Existing access checks apply.
        $inlineSignedPdf = $mime === 'application/pdf'
            && self::isFinalizedPdf($report, $attachment);

        return $download || $mime === 'image/tiff' || ($mime === 'application/pdf' && ! $inlineSignedPdf)
            ? $disk->download($attachment->file_path, $name, $headers)
            : $disk->response($attachment->file_path, $name, $headers);
    }

    public function update(Request $request, ServiceReport $serviceReport, int $attachment)
    {
        $actor = $this->actor($request, $serviceReport);
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'caption' => ['present', 'nullable', 'string', 'max:500'],
        ]);

        $this->locked($actor, $serviceReport, (int) $data['revision'], function ($report) use ($actor, $attachment, $data) {
            $this->creation->authorizeEdit($actor, $report);
            $item = $report->attachments()->findOrFail($attachment);
            $this->assertMutable($report, $item);
            $item->fill(['caption' => $data['caption']])->save();
        });

        return redirect()->back()->with('success', 'Attachment updated.');
    }

    public function destroy(Request $request, ServiceReport $serviceReport, int $attachment)
    {
        $actor = $this->actor($request, $serviceReport);
        $data = $request->validate(['revision' => ['required', 'integer', 'min:1']]);

        $this->locked($actor, $serviceReport, (int) $data['revision'], function ($report) use ($actor, $attachment) {
            $this->creation->authorizeEdit($actor, $report);
            $item = $report->attachments()->findOrFail($attachment);
            $this->assertMutable($report, $item);
            // Preserve evidence bytes for previously submitted revisions.
            $item->delete();
        });

        return redirect()->back()->with('success', 'Attachment removed from the current report.');
    }

    public static function present(ServiceReportAttachment $item, ServiceReport $report, User $actor): array
    {
        return [
            'id' => $item->id,
            'attachment_type' => $item->attachment_type,
            'revision' => $item->revision,
            'signature_role' => $item->signature_role,
            'name' => $item->original_filename,
            'mime_type' => $item->mime_type,
            'file_size' => $item->file_size,
            'caption' => $item->caption,
            'sort_order' => $item->sort_order,
            'is_compressed' => $item->is_compressed,
            'compression_eligible_at' => $item->compressionEligibleAt(),
            'can_compress' => app(ServiceReportPhotoCompressionService::class)->canCompress($actor, $report, $item),
            'original_file_size' => $item->original_file_size,
            'compression_percentage' => $item->compressionPercentage(),
            'saved_bytes' => $item->savedBytes(),
            'compressed_at' => $item->compressed_at?->toIso8601String(),
            'compression_url' => route('service-reports.attachments.compress', [$report, $item->id]),
            'url' => route('service-reports.attachments.show', [$report, $item->id]),
            'download_url' => route('service-reports.attachments.download', [$report, $item->id]),
            'is_finalized_pdf' => self::isFinalizedPdf($report, $item),
            'can_edit' => $report->isEditable()
                && ! self::isFinalizedPdf($report, $item)
                && (! $item->isSignature() || $item->belongsToRevision((int) $report->revision)),
        ];
    }

    private function actor(Request $request, ServiceReport $report): User
    {
        $actor = $request->user();
        abort_unless($actor instanceof User, 403);
        $this->creation->authorizeView($actor, $report);

        return $actor;
    }

    private function locked(User $actor, ServiceReport $initial, int $revision, Closure $callback): mixed
    {
        // Match the workflow service lock order. No transaction retry
        // around filesystem writes, because storage is not transactional.
        return DB::transaction(function () use ($actor, $initial, $revision, $callback) {
            Project::query()->whereKey($initial->project_id)->lockForUpdate()->firstOrFail();
            $report = ServiceReport::query()->where('project_id', $initial->project_id)
                ->lockForUpdate()->findOrFail($initial->id);
            $this->creation->authorizeView($actor, $report);
            if ((int) $report->revision !== $revision) {
                $this->fail('revision', 'Refresh the report before modifying evidence.');
            }

            return $callback($report);
        });
    }

    private static function isFinalizedPdf(ServiceReport $report, ServiceReportAttachment $item): bool
    {
        return $item->attachment_type === ServiceReportAttachment::TYPE_DOCUMENT
            && str_starts_with((string) $item->file_path, 'service-reports/'.$report->id.'/signed-pdfs/');
    }

    private function assertMutable(ServiceReport $report, ServiceReportAttachment $item): void
    {
        if (self::isFinalizedPdf($report, $item)) {
            $this->fail('attachment', 'Finalized signed PDFs cannot be edited or removed.');
        }
        if ($item->revision > $report->revision
            || ($item->isSignature() && ! $item->belongsToRevision((int) $report->revision))) {
            $this->fail('attachment', 'Historical signatures cannot be changed.');
        }
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
