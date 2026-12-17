<?php

namespace App\Services;

use App\Models\ToolboxTalk;
use App\Models\ToolboxTalkAttachment;
use App\Models\ToolboxTalkAttendance;
use Barryvdh\DomPDF\PDF;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Read-only export mapper for the existing Toolbox Talk structure.
 *
 * Nothing in this service changes the report, attendance, stock,
 * attachment compression status, review state or project lifecycle.
 */
class ToolboxTalkPdfService
{
    private const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
    private const MAX_IMAGE_PIXELS = 25_000_000;

    public function __construct(
        private CorporatePdfService $pdfService
    ) {}

    public function render(ToolboxTalk $talk): PDF
    {
        return $this->pdfService->render(
            'pdf.toolbox-talk',
            $this->viewData($talk)
        );
    }

    public function viewData(ToolboxTalk $talk): array
    {
        $talk->loadMissing([
            'project',
            'deployment',
            'foreman',
            'creator',
            'conductor',
            'reviewer',
            'attendances',
            'attachments',
        ]);

        $attendance = $talk->attendances->sortBy('id')->values();
        $attending = $attendance->filter(
            fn (ToolboxTalkAttendance $row) => $row->hasAttended()
        )->values();

        $assessment = $this->buildAssessment($talk, $attendance);
        $hazards = $this->hazardRows($talk);
        $permitRows = $this->permitRows($talk);
        $activeCount = $attending->count();
        $total = $assessment['total'];
        $assessed = $assessment['assessed'];
        $unassessed = max(0, $total - $assessed);
        $unresolved = $assessment['unresolved'];

        $isSite = $talk->isSiteToolbox();
        $title = $isSite ? 'Site Toolbox Talk' : 'General Toolbox Talk';
        $status = ucfirst(str_replace('_', ' ', (string) $talk->status));
        $date = $talk->briefing_date?->format('d F Y');

        // Preserve the original names, company, and position from the
        // attendance snapshot rather than substituting today's roster.
        $attendees = $attendance->map(function (ToolboxTalkAttendance $row) use ($assessment) {
            $id = (int) $row->id;
            $person = $row->participant_name;
            if ($row->worker_id !== null) {
                $person = $this->join([$person, 'Worker ID #'.$row->worker_id], ' / ');
            }

            $timing = $this->join([
                $row->arrival_time ? 'In '.$this->time($row->arrival_time) : null,
                $row->departure_time ? 'Out '.$this->time($row->departure_time) : null,
            ], ' / ');

            $attendanceStatus = $row->statusLabel();
            if ($row->hasAttended()) {
                $attendanceStatus .= $row->hasAcknowledgedBriefing()
                    ? '; acknowledged'
                    : '; acknowledgment not recorded';
            }

            $ppe = $assessment['by_attendee'][$id] ?? null;

            if (! $row->hasAttended()) {
                $ppeLabel = 'Not attending';
                $ppeTone = 'neutral';
            } elseif ($ppe === null || $ppe['total'] === 0) {
                $ppeLabel = 'Not assessed';
                $ppeTone = 'neutral';
            } else {
                $ppeLabel = $ppe['assessed'].'/'.$ppe['total'].' assessed';
                if ($ppe['violations'] > 0) {
                    $ppeLabel .= '; '.$ppe['violations'].' noncompliant';
                }
                if ($ppe['unresolved'] > 0) {
                    $ppeLabel .= '; '.$ppe['unresolved'].' unresolved';
                }
                $ppeTone = $ppe['unresolved'] > 0 || $ppe['violations'] > 0
                    ? 'danger'
                    : ($ppe['assessed'] < $ppe['total'] ? 'warning' : (
                        $ppe['compliant'] === $ppe['total'] ? 'success' : 'neutral'
                    ));
            }

            return [
                'name_id' => $person,
                'company_role' => $this->join([
                    $row->company,
                    $row->position,
                    ucfirst($row->participant_type),
                ], ' / '),
                // The existing Blade key is retained for compatibility.
                // Rename the displayed column to Attendance / acknowledgment.
                'fitness' => $this->join([$attendanceStatus, $timing], '; '),
                'ppe' => $ppeLabel,
                'ppe_tone' => $ppeTone,
            ];
        })->all();

        $topics = array_values(array_filter(
            $talk->safety_topics ?? [],
            fn ($topic) => is_string($topic) && filled($topic)
        ));
        if (filled($talk->other_topic)) {
            $topics[] = 'Other: '.$talk->other_topic;
        }

        $summary = $this->summaryRows(
            $talk,
            $attendance,
            $activeCount,
            $assessment,
            $hazards
        );

        // Only attachment rows belonging to this talk's relationship
        // are used. Soft-deleted attachments are excluded by Eloquent.
        $photos = $talk->attachments
            ->filter(fn ($attachment) => $attachment->isPhoto())
            ->sortBy('sort_order')
            ->values()
            ->map(fn ($attachment) => [
                'caption' => $attachment->caption ?? $attachment->original_filename,
                'image' => $this->imageData($attachment),
            ])->all();

        // Submission sets signed_at in the existing controller.
        // No per-person signature mapping or submitter identity is saved.
        // Do NOT attach an unlabeled signature image to a person's name.
        $signatures = [];
        if ($talk->signed_at !== null) {
            $signatures[] = [
                'name' => null,
                'role' => 'Recorded submission confirmation',
                'signed_at' => $this->dateTime($talk->signed_at),
                'image' => null,
            ];
        }

        $report = [
            'session' => [
                'project' => $talk->project
                    ? $this->join([
                        $talk->project->project_code,
                        $talk->project->project_name,
                    ], ' - ')
                    : null,
                'client_venue' => $this->join([
                    $talk->project?->client_name,
                    $talk->location,
                ], ' / '),
                'category_session' => $this->join([
                    $isSite ? 'Site Toolbox' : 'General Toolbox',
                    $talk->work_phase,
                    $talk->site_type,
                ], ' / '),
                'start_time' => $this->join([
                    $this->time($talk->start_time),
                    $talk->end_time ? 'End '.$this->time($talk->end_time) : null,
                ], ' / '),
                'department_gps' => $this->join([
                    $talk->latitude !== null && $talk->longitude !== null
                        ? 'GPS: '.$talk->latitude.', '.$talk->longitude
                        : null,
                ]),
                'conducted_by' => $talk->conductor?->name,
            ],

            'metrics' => [
                [
                    'label' => 'Attendance',
                    'value' => $activeCount,
                    'detail' => 'Present or late / '.$attendance->count().' roster',
                    'tone' => 'info',
                ],
                [
                    'label' => 'Hazards',
                    'value' => $hazards['count'],
                    'detail' => 'Recorded hazards',
                    'tone' => 'info',
                ],
                [
                    'label' => 'PPE assessments',
                    'value' => $assessed.'/'.$total,
                    'detail' => $total === 0 ? 'No attending roster' : $unassessed.' not assessed',
                    'tone' => $unassessed > 0 ? 'warning' : (
                        $total > 0 && $unresolved === 0 ? 'info' : 'neutral'
                    ),
                ],
                [
                    'label' => 'Open PPE actions',
                    'value' => $unresolved,
                    'detail' => $activeCount > 0 ? 'Attending participants' : 'No attending roster',
                    'tone' => $unresolved > 0 ? 'danger' : 'neutral',
                ],
            ],

            'safety_restriction' => $unresolved > 0
                ? $unresolved.' unresolved PPE exception(s) recorded. This report does not establish clearance for affected work.'
                : null,

            'topics' => $topics,
            'summary' => $summary,
            'attendance' => $attendees,
            'hazards' => $hazards['rows'],
            'ppe_summary' => $activeCount === 0
                ? 'No present or late participants. PPE compliance has not been established.'
                : sprintf(
                    '%d of %d person-item assessments recorded; %d not assessed, %d noncompliant, %d unresolved. Not applicable is an assessed result, not a compliant result. Legacy unlinked assessments are excluded from individual totals.',
                    $assessed,
                    $total,
                    $unassessed,
                    $assessment['violations'],
                    $unresolved
                ),
            'ppe' => $assessment['rows'],
            'permits' => $permitRows,
            'corrective_actions' => $assessment['actions'],
            'emergency' => $this->emergencyRows($talk),
            'photos' => $photos,
            'signoff_summary' => $this->join([
                $talk->conductor?->name ? 'Conducted by '.$talk->conductor->name : null,
                'Attendance: '.$activeCount.' present or late',
                'Acknowledgments: '.$attending->filter(fn ($row) => $row->hasAcknowledgedBriefing())->count().'/'.$activeCount,
                $talk->submitted_at ? 'Submitted '.$this->dateTime($talk->submitted_at) : 'Not submitted',
            ], '. ').'.',
            'signatures' => $signatures,
            'include_signatures' => false,
            'signature_note' => 'This export records the stored submission confirmation and names. The current data does not identify a person-specific handwritten signature; no signature image has been inferred or copied.',
            'accountability' => $this->accountabilityRows($talk, $status),
            // No revision-history relationship is exposed by the current model.
            'history' => [],
        ];

        return [
            'document' => [
                'title' => $title,
                'reference' => $talk->reference_number,
                'subtitle' => $this->join([
                    $talk->reference_number,
                    $status,
                    $date,
                ], ' / '),
                'footer' => $talk->isDraft()
                    ? 'DRAFT - not submitted'
                    : $status.' record',
            ],
            'report' => $report,
        ];
    }

    private function buildAssessment(ToolboxTalk $talk, $attendance): array
    {
        $items = array_values(ToolboxTalk::PPE_ITEMS);
        $expected = array_fill_keys($items, true);
        $roster = $attendance->keyBy('id');

        $stored = [];
        $unlinked = [];

        foreach ($talk->ppe_assessment ?? [] as $row) {
            if (! is_array($row) || ! filled($row['item'] ?? null)) {
                continue;
            }

            $id = (int) ($row['attendance_id'] ?? 0);
            if ($id && $roster->has($id) && isset($expected[$row['item']])) {
                $stored[$id][$row['item']][] = $row;
            } else {
                $unlinked[] = $row;
            }
        }

        $result = [
            'rows' => [],
            'actions' => [],
            'by_attendee' => [],
            'total' => 0,
            'assessed' => 0,
            'violations' => 0,
            'unresolved' => 0,
        ];

        // By PPE item, then individual attendee. Every attending
        // participant gets a row for every catalog item, even when no
        // assessment was saved. Inactive attendees' saved rows are
        // still shown, but excluded from current readiness totals.
        foreach ($items as $item) {
            foreach ($attendance as $person) {
                $id = (int) $person->id;
                $active = $person->hasAttended();
                $records = $stored[$id][$item] ?? [];

                if (! $active && $records === []) {
                    continue;
                }

                $personName = $person->participant_name;
                if (! $active) {
                    $personName .= ' (not attending)';
                }

                $duplicate = count($records) > 1;
                $record = $records[0] ?? [];
                $status = $duplicate ? 'unmarked' : ($record['status'] ?? 'unmarked');
                [$label, $tone] = $this->ppeStatus($status);

                $assessed = in_array($status, ['compliant', 'non_compliant', 'not_applicable'], true);
                $violation = $status === 'non_compliant';
                $resolved = $violation
                    && filter_var($record['resolved'] ?? false, FILTER_VALIDATE_BOOLEAN)
                    && filled($record['corrective_action'] ?? null);
                $open = $violation && ! $resolved;

                if ($duplicate) {
                    $label = 'Conflicting records - review required';
                    $tone = 'danger';
                } elseif ($resolved) {
                    $label .= ' (resolved)';
                }

                $result['rows'][] = [
                    'item' => $item,
                    'worker' => $personName,
                    'status' => $label,
                    'tone' => $tone,
                ];

                if ($active) {
                    $stats = $result['by_attendee'][$id] ?? [
                        'total' => 0, 'assessed' => 0, 'compliant' => 0,
                        'violations' => 0, 'unresolved' => 0,
                    ];
                    $stats['total']++;
                    $stats['assessed'] += (int) $assessed;
                    $stats['compliant'] += (int) ($status === 'compliant');
                    $stats['violations'] += (int) $violation;
                    $stats['unresolved'] += (int) $open;
                    $result['by_attendee'][$id] = $stats;
                    $result['total']++;
                    $result['assessed'] += (int) $assessed;
                    $result['violations'] += (int) $violation;
                    $result['unresolved'] += (int) $open;
                }

                if ($violation) {
                    $this->appendAction(
                        $result['actions'],
                        $personName,
                        $item,
                        $record,
                        $resolved
                    );
                }

                // Preserve conflicting original entries without granting
                // compliance or counting either duplicated result.
                if ($duplicate) {
                    foreach ($records as $index => $conflicting) {
                        [$originalLabel] = $this->ppeStatus($conflicting['status'] ?? null);
                        $result['rows'][] = [
                            'item' => $item.' (conflict record '.($index + 1).')',
                            'worker' => $personName,
                            'status' => $originalLabel.' - excluded from totals',
                            'tone' => 'warning',
                        ];
                        if (($conflicting['status'] ?? null) === 'non_compliant') {
                            $this->appendAction($result['actions'], $personName, $item, $conflicting, false);
                        }
                    }
                }
            }
        }

        // Legacy aggregate/unlinked assessments cannot prove an
        // individual was assessed, but may be retained as evidence.
        foreach ($unlinked as $row) {
            [$label] = $this->ppeStatus($row['status'] ?? null);
            $result['rows'][] = [
                'item' => (string) $row['item'],
                'worker' => isset($row['attendance_id'])
                    ? 'Unlinked attendance #'.$row['attendance_id']
                    : 'Legacy aggregate (no individual)',
                'status' => $label.' - excluded from totals',
                'tone' => 'warning',
            ];
            if (($row['status'] ?? null) === 'non_compliant') {
                $this->appendAction(
                    $result['actions'],
                    'Unlinked / historical assessment',
                    (string) $row['item'],
                    $row,
                    filter_var($row['resolved'] ?? false, FILTER_VALIDATE_BOOLEAN)
                        && filled($row['corrective_action'] ?? null)
                );
            }
        }

        return $result;
    }

    private function ppeStatus(?string $status): array
    {
        return match ($status) {
            'compliant' => ['Compliant', 'success'],
            'non_compliant' => ['Noncompliant', 'danger'],
            'not_applicable' => ['Not applicable', 'neutral'],
            null, 'unmarked' => ['Not assessed', 'neutral'],
            default => ['Unrecognized result - review required', 'warning'],
        };
    }

    private function appendAction(
        array &$actions,
        string $worker,
        string $item,
        array $record,
        bool $resolved
    ): void {
        $chunks = $this->chunks($record['corrective_action'] ?? null, 500);
        foreach ($chunks as $index => $chunk) {
            $actions[] = [
                'worker' => $worker,
                'item' => $item.($index > 0 ? ' (continued)' : ''),
                'resolution' => $resolved ? 'Resolved - recorded' : 'Open / verification required',
                'observation' => 'Noncompliant PPE assessment',
                'action' => $chunk,
                'tone' => $resolved ? 'success' : 'danger',
            ];
        }
    }

    private function hazardRows(ToolboxTalk $talk): array
    {
        $rows = [];
        $count = 0;
        foreach ($talk->hazards ?? [] as $hazard) {
            if (! is_array($hazard) || ! filled($hazard['hazard'] ?? null)) {
                continue;
            }
            $count++;
            foreach ($this->chunks($hazard['control'] ?? null, 550) as $index => $control) {
                $rows[] = [
                    'hazard' => $hazard['hazard'].($index > 0 ? ' (continued)' : ''),
                    'control' => $control,
                ];
            }
        }

        return ['count' => $count, 'rows' => $rows];
    }

    private function permitRows(ToolboxTalk $talk): array
    {
        $stored = collect($talk->work_permits ?? [])->keyBy('permit');
        $names = $talk->isSiteToolbox()
            ? array_unique([...ToolboxTalk::PERMIT_ITEMS, ...$stored->keys()->all()])
            : $stored->keys()->all();

        $rows = [];

        foreach ($names as $name) {
            $permit = $stored->get($name, []);
            [$status, $tone] = match ($permit['status'] ?? 'unmarked') {
                'available' => filled($permit['reference_number'] ?? null)
                    ? ['Available', 'success']
                    : ['Available - reference missing', 'warning'],
                'missing' => ['Missing', 'danger'],
                'not_applicable' => ['Not required', 'neutral'],
                default => ['Not assessed', 'neutral'],
            };
            $rows[] = [
                'permit' => $name,
                'status' => $status,
                'detail' => $permit['reference_number'] ?? null,
                'tone' => $tone,
            ];
        }

        return $rows;
    }

    private function summaryRows($talk, $attendance, int $activeCount, array $assessment, array $hazards): array
    {
        $total = $assessment['total'];
        $rows = [
            [
                'label' => 'Personnel',
                'result' => sprintf(
                    '%d present or late; %d absent; %d excused; %d unmarked. Fitness for work is not recorded by the current attendance structure.',
                    $activeCount,
                    $attendance->where('attendance_status', 'absent')->count(),
                    $attendance->where('attendance_status', 'excused')->count(),
                    $attendance->where('attendance_status', 'unmarked')->count()
                ),
            ],
            ['label' => 'Hazards discussed', 'result' => $hazards['count'].' recorded'],
            [
                'label' => 'PPE assessment',
                'result' => $assessment['assessed'].'/'.$total.' assessed; '.
                    ($total - $assessment['assessed']).' not assessed; '.
                    $assessment['violations'].' noncompliant.',
            ],
            [
                'label' => 'Corrective action',
                'result' => $assessment['unresolved'].' unresolved PPE exception(s) for attending participants.',
            ],
            [
                'label' => 'Emergency information',
                'result' => 'Nearest hospital: '.($talk->nearest_hospital ?: 'Not recorded').
                    '; '.count($talk->emergency_contacts ?? []).' emergency contact record(s).',
            ],
        ];

        foreach ([
            'Work scope' => $talk->work_scope,
            'Key briefing points' => $talk->key_points,
            'Lessons learned' => $talk->lessons_learned,
            'Additional controls' => $talk->additional_controls,
            'Observations' => $talk->observations,
            'Near misses' => $talk->near_misses,
            'Follow-up actions' => $talk->follow_up_actions,
        ] as $label => $value) {
            if (filled($value)) {
                $this->appendSummary($rows, $label, $value);
            }
        }

        foreach ($attendance as $person) {
            if (filled($person->remarks)) {
                $this->appendSummary(
                    $rows,
                    'Attendance remarks - '.$person->participant_name,
                    $person->remarks
                );
            }
        }

        return $rows;
    }

    private function appendSummary(array &$rows, string $label, string $value): void
    {
        foreach ($this->chunks($value, 700) as $index => $text) {
            $rows[] = [
                'label' => $label.($index > 0 ? ' (continued)' : ''),
                'result' => $text,
            ];
        }
    }

    private function emergencyRows(ToolboxTalk $talk): array
    {
        $rows = [
            ['label' => 'Nearest hospital', 'value' => $talk->nearest_hospital],
            ['label' => 'Hospital contact', 'value' => $talk->hospital_contact],
        ];

        foreach ($talk->emergency_contacts ?? [] as $contact) {
            if (! is_array($contact)) {
                continue;
            }
            $rows[] = [
                'label' => $contact['name'] ?? 'Emergency contact',
                'value' => $contact['contact'] ?? null,
            ];
        }
        return $rows;
    }

    private function accountabilityRows(ToolboxTalk $talk, string $status): array
    {
        $rows = [
            ['label' => 'Filed by', 'value' => $talk->creator?->name],
            ['label' => 'Assigned foreman', 'value' => $talk->foreman?->name],
            ['label' => 'Conducted by', 'value' => $talk->conductor?->name],
            ['label' => 'Current status', 'value' => $status],
            ['label' => 'Created', 'value' => $this->dateTime($talk->created_at)],
            ['label' => 'Last modified', 'value' => $this->dateTime($talk->updated_at)],
            ['label' => 'Submitted', 'value' => $this->dateTime($talk->submitted_at)],
            ['label' => 'Reviewed by', 'value' => $talk->reviewer?->name],
            ['label' => 'Reviewed at', 'value' => $this->dateTime($talk->reviewed_at)],
            ['label' => 'Late filing', 'value' => $talk->is_late ? 'Yes' : 'No'],
        ];

        if (filled($talk->late_reason)) {
            foreach ($this->chunks($talk->late_reason, 400) as $index => $chunk) {
                $rows[] = ['label' => 'Late filing reason'.($index > 0 ? ' (continued)' : ''), 'value' => $chunk];
            }
        }

        return $rows;
    }

    /**
     * Use only an authorized attachment's stored bytes. This does not
     * compress or overwrite the original attachment. WebP is converted
     * in memory when GD is available, since the Blade accepts PNG/JPEG.
     */
    private function imageData(ToolboxTalkAttachment $attachment): ?string
    {
        $stream = null;
        try {
            if (! $attachment->isImage() || ! $attachment->disk || ! $attachment->file_path) {
                return null;
            }

            $stream = Storage::disk($attachment->disk)->readStream($attachment->file_path);
            if (! is_resource($stream)) {
                return null;
            }

            $bytes = stream_get_contents($stream, self::MAX_IMAGE_BYTES + 1);
            if ($bytes === false || strlen($bytes) > self::MAX_IMAGE_BYTES) {
                return null;
            }

            $info = @getimagesizefromstring($bytes);
            if (! $info || ($info[0] * $info[1]) > self::MAX_IMAGE_PIXELS) {
                return null;
            }

            $mime = $info['mime'] ?? '';
            if (! in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true)) {
                return null;
            }

            if ($mime === 'image/webp') {
                if (! function_exists('imagecreatefromstring') || ! function_exists('imagepng')) {
                    return null;
                }

                $image = @imagecreatefromstring($bytes);
                if ($image === false) {
                    return null;
                }

                ob_start();
                try {
                    $ok = imagepng($image);
                    $converted = ob_get_contents();
                } finally {
                    ob_end_clean();
                    imagedestroy($image);
                }
                if (! $ok || $converted === false || strlen($converted) > self::MAX_IMAGE_BYTES) {
                    return null;
                }
                $bytes = $converted;
                $mime = 'image/png';
            }

            return 'data:'.$mime.';base64,'.base64_encode($bytes);
        } catch (Throwable $exception) {
            Log::warning('Toolbox Talk PDF photo could not be loaded.', [
                'attachment_id' => $attachment->id,
                'exception_type' => get_class($exception),
            ]);
            return null;
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }
    }

    private function dateTime(?DateTimeInterface $value): ?string
    {
        return $value
            ? CarbonImmutable::instance($value)->timezone('Asia/Manila')->format('d M Y, g:i A').' PHT'
            : null;
    }

    private function time(?string $value): ?string
    {
        if (! $value) {
            return null;
        }

        if (preg_match('/^(\d{1,2}):(\d{2})(?::\d{2})?$/', $value, $parts)) {
            $hour = (int) $parts[1];
            if ($hour < 24 && (int) $parts[2] < 60) {
                return (($hour % 12) ?: 12).':'.$parts[2].($hour < 12 ? ' AM' : ' PM').' PHT';
            }
        }
        return $value;
    }

    private function join(array $values, string $separator = ' / '): ?string
    {
        $values = array_values(array_filter($values, fn ($value) => filled($value)));

        return $values === [] ? null : implode($separator, $values);
    }

    private function chunks(?string $value, int $limit): array
    {
        if (! filled($value)) {
            return [null];
        }

        // Avoid giant unbreakable rows in DOMPDF. Preserve every character
        // and prefer a whitespace boundary near the end of each segment.
        $parts = [];
        $remaining = $value;
        while (mb_strlen($remaining, 'UTF-8') > $limit) {
            $prefix = mb_substr($remaining, 0, $limit, 'UTF-8');
            $space = mb_strrpos($prefix, ' ', 0, 'UTF-8');
            $newline = mb_strrpos($prefix, "\n", 0, 'UTF-8');
            $boundary = max($space === false ? 0 : $space, $newline === false ? 0 : $newline);
            $cut = $boundary >= (int) ($limit * 0.65) ? $boundary + 1 : $limit;
            $parts[] = mb_substr($remaining, 0, $cut, 'UTF-8');
            $remaining = mb_substr($remaining, $cut, null, 'UTF-8');
        }

        if ($remaining !== '') {
            $parts[] = $remaining;
        }

        return $parts;
    }
}
