<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\ServiceReportAttachment;
use App\Models\User;
use Barryvdh\DomPDF\PDF;
use GdImage;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Builds a printable record from saved report data.
 * Submitted/approved reports use their immutable submission snapshot,
 * not the latest project master, roster, or Gantt plan.
 */
class ServiceReportPdfService
{
    private const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
    private const MAX_IMAGE_PIXELS = 40000000;
    private const TOTAL_IMAGE_BUDGET = 18 * 1024 * 1024;

    public function __construct(
        private readonly CorporatePdfService $corporate,
        private readonly ServiceReportCreationService $creation,
        private readonly ServiceReportSnapshotService $snapshots,
        private readonly ServiceReportProgressService $progress,
    ) {}

    public function render(
        User $actor,
        ServiceReport $report,
        string $audience = 'internal',
        bool $includeSignatures = false,
        array $temporarySignatures = [],
    ): PDF {
        return $this->corporate->render(
            'pdf.service-report',
            $this->viewData($actor, $report, $audience, $includeSignatures, $temporarySignatures)
        );
    }

    public function viewData(
        User $actor,
        ServiceReport $initial,
        string $audience = 'internal',
        bool $includeSignatures = false,
        array $temporarySignatures = [],
    ): array {
        abort_unless(in_array($audience, ['internal', 'client'], true), 422);
        $this->creation->authorizeView($actor, $initial);

        // Capture a consistent report revision and its evidence. Release
        // database locks before the expensive PDF renderer is invoked.
        return DB::transaction(function () use ($actor, $initial, $audience, $includeSignatures, $temporarySignatures) {
            Project::query()->whereKey($initial->project_id)->lockForUpdate()->firstOrFail();
            $report = ServiceReport::query()->where('project_id', $initial->project_id)
                ->lockForUpdate()->findOrFail($initial->id);
            $this->creation->authorizeView($actor, $report);

            if ($report->isEditable()) {
                $snapshot = $this->snapshots->capture($report, $this->draftProgress($report));
            } else {
                $snapshot = $this->snapshots->submittedRevision($report);
            }

            return $this->prepare($report, $snapshot, $audience, $includeSignatures, $temporarySignatures);
        });
    }

    private function draftProgress(ServiceReport $report): ?array
    {
        $progress = $this->progress->forReport($report);

        if (! ($progress['visible'] ?? false)) {
            return null;
        }

        return [
            'method' => 'weighted_daily_increments',
            'verified' => false,
            // On a returned report the previous revision may be suggested
            // in the editor, but it is not a saved value for this revision.
            'activities' => collect($progress['activities'] ?? [])->map(fn ($row) => [
                'activity_id' => $row['id'],
                'name' => $row['activity_name'],
                'weight' => $row['weight'],
                'planned_start_date' => $row['planned_start_date'],
                'planned_end_date' => $row['planned_end_date'],
                'planned_percent' => ($row['saved_for_revision'] ?? false) ? $row['planned_percent'] : null,
                'actual_percent' => ($row['saved_for_revision'] ?? false) ? $row['actual_percent'] : null,
            ])->values()->all(),
        ];
    }

    private function prepare(
        ServiceReport $report,
        array $snapshot,
        string $audience,
        bool $includeSignatures,
        array $temporarySignatures = [],
    ): array
    {
        $record = $snapshot['report'] ?? [];
        $project = $record['project_snapshot'] ?? [];
        $isDaily = $report->isDaily();
        $internal = $audience === 'internal';
        $technical = $report->allowsTechnicalChecks();
        $crew = collect($record['crew_snapshot'] ?? [])->map(function ($row) use ($internal) {
            return [
                'name' => $row['name'] ?? null,
                'worker_code' => $internal ? ($row['worker_code'] ?? null) : null,
                'position' => $row['position'] ?? null,
                'company' => $row['company'] ?? null,
                'attendance_status' => $this->label($row['attendance_status'] ?? null),
                'fitness_status' => $internal ? $this->label($row['fitness_status'] ?? null) : null,
                'attended' => in_array($row['attendance_status'] ?? null, ['present', 'late'], true),
                'attendance_recorded' => in_array($row['attendance_status'] ?? null, ['present', 'late', 'absent', 'excused'], true),
            ];
        })->values()->all();

        $site = collect($record['site_checks'] ?? [])->keyBy('id');
        $siteRows = collect(ServiceReportValidationService::SITE_CHECKS)
            ->map(fn ($label, $id) => [
                'label' => $label,
                'status' => $this->label($site->get($id)['status'] ?? null),
                'finding' => $site->get($id)['finding'] ?? null,
            ])->values()->all();

        $weather = collect($record['weather'] ?? [])->sortBy('hour')->map(fn ($row) => [
            'hour' => isset($row['hour']) ? sprintf('%02d:00', (int) $row['hour']) : null,
            'condition' => $this->label($row['condition'] ?? null),
            'interrupted' => match ($row['interrupted'] ?? null) {
                true, 1, '1' => 'Yes',
                false, 0, '0' => 'No',
                default => null,
            },
            'remarks' => $row['remarks'] ?? null,
        ])->values()->all();

        $readings = $tests = [];
        $thermal = null;
        if ($technical) {
            $recordedReadings = collect($record['readings'] ?? [])->keyBy('id');
            $readings = collect(ServiceReportValidationService::READINGS)->map(function ($definition, $id) use ($recordedReadings) {
                $row = $recordedReadings->get($id) ?? [];
                return [
                    'label' => $definition['label'],
                    'unit' => $definition['unit'],
                    'before' => $row['before'] ?? null,
                    'after' => $row['after'] ?? null,
                    'interpretation' => $row['interpretation'] ?? null,
                ];
            })->values()->all();

            $recordedTests = collect($record['tests'] ?? [])->keyBy('id');
            $tests = collect(ServiceReportValidationService::TESTS)->map(fn ($label, $id) => [
                'label' => $label,
                'result' => $this->label($recordedTests->get($id)['result'] ?? null),
                'observation' => $recordedTests->get($id)['observation'] ?? null,
            ])->values()->all();

            $thermal = [
                'ambient_temperature' => $record['thermal_scan']['ambient_temperature'] ?? null,
                'components' => $record['thermal_scan']['components'] ?? [],
            ];
        }

        // Load only evidence explicitly captured for this revision.
        // Soft-deleted historical evidence is eligible only when named
        // in the saved submission snapshot. Never query unrelated files.
        // Reserve preview capacity for explicitly requested signatures first.
        $references = collect($snapshot['attachments'] ?? [])->sort(function ($a, $b) {
            $priority = (($a['type'] ?? null) === 'signature' ? 0 : 1)
                <=> (($b['type'] ?? null) === 'signature' ? 0 : 1);
            return $priority ?: (($a['sort_order'] ?? 0) <=> ($b['sort_order'] ?? 0));
        });
        $attachments = $report->attachments()->withTrashed()
            ->whereIn('id', $references->pluck('id')->filter()->all())->get()->keyBy('id');
        $budget = self::TOTAL_IMAGE_BUDGET;
        $photos = $documents = [];
        $signatures = $temporarySignatures;
        $signatureReferences = array_fill_keys(array_keys($temporarySignatures), true);

        foreach ($references as $reference) {
            $item = $attachments->get($reference['id'] ?? 0);
            $type = $reference['type'] ?? null;
            if ($item && ($item->attachment_type !== $type
                || (int) $item->revision !== (int) ($reference['revision'] ?? 0))) {
                $item = null;
            }

            if ($type === 'signature') {
                if ((int) ($reference['revision'] ?? 0) !== (int) $report->revision
                    || ! isset(ServiceReportValidationService::SIGN_OFF_ROLES[$reference['signature_role'] ?? ''])
                    || ($item && $item->signature_role !== $reference['signature_role'])) {
                    continue;
                }
                $signatureReferences[$reference['signature_role']] = true;
                if ($includeSignatures && ! isset($signatures[$reference['signature_role']])) {
                    $signatures[$reference['signature_role']] = $this->imageData($item, $budget, 1000);
                }
                continue;
            }

            $evidence = [
                'id' => $reference['id'] ?? null,
                'name' => $reference['original_filename'] ?? null,
                'caption' => $reference['caption'] ?? null,
                'captured_at' => $reference['captured_at'] ?? null,
            ];

            if ($type === 'photo') {
                $image = $this->imageData($item, $budget, 1600);
                $photos[] = [
                    ...$evidence,
                    'image_data' => $image,
                    'image_note' => $image === null ? 'Image preview unavailable; refer to the stored original attachment.' : null,
                    'compressed' => $internal ? (bool) ($item?->is_compressed ?? false) : null,
                ];
            } elseif ($type === 'document') {
                $documents[] = $evidence;
            }
        }

        $signOff = collect(ServiceReportValidationService::SIGN_OFF_ROLES)->map(function ($label, $role) use ($record, $signatures, $signatureReferences, $includeSignatures) {
            $entry = $record['sign_off'][$role] ?? [];
            return [
                'role' => $role,
                'label' => $label,
                'name' => $entry['name'] ?? null,
                'designation' => $entry['designation'] ?? null,
                'confirmed' => (bool) ($entry['confirmed'] ?? false),
                'signature_recorded' => isset($signatureReferences[$role]),
                'signature_image' => $includeSignatures ? ($signatures[$role] ?? null) : null,
                'signature_note' => $includeSignatures && isset($signatureReferences[$role])
                    && ! isset($signatures[$role]) ? 'Signature preview unavailable.' : null,
            ];
        })->values()->all();

        $recordedActivities = $isDaily ? ($snapshot['activities'] ?? []) : [];
        $progress = $isDaily && $report->isProgressEligibleJob() ? ($snapshot['progress'] ?? null) : null;

        $report->loadMissing('reviewer:id,name');
        $review = [
            'status' => $report->statusLabel(),
            'reviewer' => $report->reviewer?->name,
            'submitted_at' => $report->submitted_at?->setTimezone('Asia/Manila')->format('Y-m-d H:i'),
            'approved_at' => $report->approved_at?->setTimezone('Asia/Manila')->format('Y-m-d H:i'),
            'review_note' => $internal ? $report->review_note : null,
            'history' => $internal ? $report->reviewLogs()->with('actor:id,name')->get()
                ->map(fn ($log) => [
                    'action' => $this->label($log->action),
                    'revision' => $log->revision,
                    'actor' => $log->actor?->name,
                    'occurred_at' => $log->occurred_at?->setTimezone('Asia/Manila')->format('Y-m-d H:i'),
                    'remarks' => $log->remarks,
                ])->values()->all() : [],
        ];

        return [
            'document' => [
                'title' => $report->reportTitle(),
                'reference' => $report->reference_number,
                'subtitle' => implode(' | ', array_filter([$project['project_code'] ?? null, $record['report_date'] ?? null, $report->statusLabel()])),
                'footer' => ($internal ? 'Internal copy' : 'Client copy').' | Revision '.$report->revision,
            ],
            'internal' => $internal,
            'include_signatures' => $includeSignatures,
            'is_daily' => $isDaily,
            'technical_visible' => $technical,
            'technical_required' => $report->isCommissioning(),
            'is_approved' => $report->isApproved(),
            'report' => [
                'reference_number' => $report->reference_number,
                'report_type' => $report->report_type,
                'report_date' => $record['report_date'] ?? null,
                'revision' => (int) $report->revision,
                'sequence' => (int) $report->sequence,
                'status' => $report->statusLabel(),
                'start_time' => $record['start_time'] ?? null,
                'end_time' => $record['end_time'] ?? null,
                'location' => $record['location'] ?? null,
                'created_by' => $record['creator_name'] ?? null,
                'foreman_name' => $record['foreman_name'] ?? null,
            ],
            'project' => $project,
            'crew' => $crew,
            'summary' => [
                'crew_assigned' => count($crew),
                'attendance_recorded' => collect($crew)->where('attendance_recorded', true)->count(),
                'crew_attended' => collect($crew)->where('attended', true)->count(),
                'activities_recorded' => count($recordedActivities),
                'photos_recorded' => count($photos),
                'weather_hours_recorded' => collect($weather)->filter(fn ($row) => $row['condition'] !== null)->count(),
                'readings_recorded' => collect($readings)->filter(fn ($row) => filled($row['after']))->count(),
                'readings_total' => count($readings),
                'tests_recorded' => collect($tests)->filter(fn ($row) => filled($row['result']) && $row['result'] !== 'Not recorded')->count(),
                'tests_total' => count($tests),
                'thermal_components' => count($thermal['components'] ?? []),
            ],
            'site_checks' => $siteRows,
            'weather' => $weather,
            'system_information' => $record['system_information'] ?? [],
            'activities' => $recordedActivities,
            'progress' => $progress,
            'readings' => $readings,
            'tests' => $tests,
            'thermal_scan' => $thermal,
            'outcome' => [
                'overall_outcome' => $this->label($record['overall_outcome'] ?? null),
                'findings' => $record['findings'] ?? null,
                'recommendations' => $record['recommendations'] ?? null,
                'follow_up_actions' => $record['follow_up_actions'] ?? null,
                'follow_up_date' => $record['follow_up_date'] ?? null,
            ],
            'photos' => $photos,
            'documents' => $documents,
            'sign_off' => $signOff,
            'review' => $review,
        ];
    }

    /**
     * Embed bounded JPEG or PNG previews from private, authorized local storage.
     * This never modifies the file or changes its compression metadata.
     */
    private function imageData(?ServiceReportAttachment $item, int &$budget, int $maxEdge): ?string
    {
        if (! $item || $item->disk !== 'local' || ! $item->isImage()
            || ! $item->fileExists() || $budget <= 0 || ! function_exists('imagecreatefromstring')) {
            return null;
        }
        $stream = null;
        $source = $preview = null;
        try {
            $disk = Storage::disk('local');
            $stream = $disk->readStream($item->file_path);
            if (! is_resource($stream)) {
                return null;
            }
            $bytes = stream_get_contents($stream, self::MAX_IMAGE_BYTES + 1);
            if ($bytes === false || strlen($bytes) > self::MAX_IMAGE_BYTES) {
                return null;
            }
            $info = @getimagesizefromstring($bytes);
            if (! $info || min($info[0], $info[1]) < 1 || $info[0] * $info[1] > self::MAX_IMAGE_PIXELS
                || ! in_array($info['mime'] ?? '', ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp', 'image/avif'], true)
                || ! $this->hasImageMemory($info[0] * $info[1], strlen($bytes))) {
                return null;
            }

            $source = @imagecreatefromstring($bytes);
            if (! $source instanceof GdImage) {
                return null;
            }
            if ($info['mime'] === 'image/jpeg' && function_exists('exif_read_data')) {
                $orientation = (int) ((@exif_read_data($disk->path($item->file_path)))['Orientation'] ?? 1);
                if (in_array($orientation, [2, 5, 7], true)) {
                    imageflip($source, IMG_FLIP_HORIZONTAL);
                } elseif ($orientation === 4) {
                    imageflip($source, IMG_FLIP_VERTICAL);
                }
                $angle = match ($orientation) {
                    3 => 180, 5, 8 => 90, 6, 7 => -90, default => 0,
                };
                if ($angle !== 0) {
                    $rotated = imagerotate($source, $angle, 0);
                    if (! $rotated instanceof GdImage) {
                        return null;
                    }
                    $source = $rotated;
                    unset($rotated);
                }
            }
            // GD can be installed without JPEG encoding support. Keep the
            // PNG fallback bounded to reduce the cost of embedding in DOMPDF.
            $canJpeg = function_exists('imagejpeg');
            $canPng = function_exists('imagepng');
            if (! $canJpeg && ! $canPng) {
                throw new \RuntimeException('GD has no JPEG or PNG encoder available.');
            }
            $width = imagesx($source);
            $height = imagesy($source);
            $edge = $canJpeg ? $maxEdge : min($maxEdge, 1200);
            $scale = min(1, $edge / max($width, $height));
            $newWidth = max(1, (int) round($width * $scale));
            $newHeight = max(1, (int) round($height * $scale));
            $preview = imagecreatetruecolor($newWidth, $newHeight);
            if (! $preview instanceof GdImage) {
                return null;
            }
            imagefill($preview, 0, 0, imagecolorallocate($preview, 255, 255, 255));
            if (! imagecopyresampled($preview, $source, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height)) {
                return null;
            }

            $encoders = [];
            if ($canJpeg) {
                $encoders['image/jpeg'] = static fn () => \imagejpeg($preview, null, 88);
            }
            if ($canPng) {
                $encoders['image/png'] = static fn () => \imagepng($preview, null, 3);
            }

            foreach ($encoders as $mime => $encode) {
                ob_start();
                try {
                    $ok = $encode();
                    $encoded = ob_get_contents();
                } catch (Throwable $encodingException) {
                    Log::warning('Service report PDF image encoder failed.', [
                        'attachment_id' => $item->id,
                        'encoder' => $mime,
                        'message' => $encodingException->getMessage(),
                    ]);
                    continue;
                } finally {
                    ob_end_clean();
                }

                if (! $ok || ! is_string($encoded) || $encoded === '') {
                    continue;
                }
                $encodedInfo = @getimagesizefromstring($encoded);
                if (($encodedInfo['mime'] ?? null) !== $mime) {
                    continue;
                }
                $uri = 'data:'.$mime.';base64,'.base64_encode($encoded);
                if (strlen($uri) > $budget) {
                    continue;
                }
                $budget -= strlen($uri);

                return $uri;
            }

            Log::warning('Service report PDF image could not be encoded within the preview budget.', [
                'attachment_id' => $item->id,
                'remaining_budget' => $budget,
            ]);
            return null;
        } catch (Throwable $exception) {
            Log::warning('Service report PDF image could not be prepared.', [
                'attachment_id' => $item->id,
                'exception_type' => get_class($exception),
                'message' => $exception->getMessage(),
                'file' => $exception->getFile(),
                'line' => $exception->getLine(),
            ]);
            return null;
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
            // GdImage objects are released by PHP; imagedestroy() is
            // deprecated in PHP 8.5 and has no effect since PHP 8.0.
            unset($source, $preview);
        }
    }

    private function hasImageMemory(int $pixels, int $bytes): bool
    {
        $limit = trim((string) ini_get('memory_limit'));
        if ($limit === '-1') {
            return true;
        }
        $multiplier = match (strtolower(substr($limit, -1))) {
            'g' => 1024 ** 3,
            'm' => 1024 ** 2,
            'k' => 1024,
            default => 1,
        };
        return (float) $limit * $multiplier - memory_get_usage(true)
            > $pixels * 12 + $bytes * 3 + 20 * 1024 * 1024;
    }

    private function label(mixed $value): ?string
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }
        return ucfirst(str_replace('_', ' ', $value));
    }
}
