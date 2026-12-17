<?php

namespace App\Services;

use App\Models\ServiceReport;
use App\Models\ServiceReportAttachment;
use Illuminate\Validation\ValidationException;

class ServiceReportSnapshotService
{
    /**
     * Capture a submitted revision, including its evidence references.
     * Called inside the report transaction with the report row locked.
     * This is an immutable review-log payload, not a second report.
     */
    public function capture(ServiceReport $report, ?array $progress = null): array
    {
        $report->load([
            'activities',
            'creator:id,name',
            'foreman:id,name',
        ]);

        $data = $report->toArray();

        // Historical photos/documents may still be used in the next
        // revision. A signature only applies to the revision it belongs to.
        $attachments = $report->attachments()
            // Finalized signed PDFs are outputs of a submission. They are
            // not input evidence and must not be carried into a later
            // revision's snapshot or listed inside another generated PDF.
            ->where('file_path', 'not like', 'service-reports/'.$report->id.'/signed-pdfs/%')
            ->where(function ($query) use ($report) {
                $query->where(function ($query) use ($report) {
                    $query->whereIn('attachment_type', [
                        ServiceReportAttachment::TYPE_PHOTO,
                        ServiceReportAttachment::TYPE_DOCUMENT,
                    ])->where('revision', '<=', $report->revision);
                })->orWhere(function ($query) use ($report) {
                    $query->where('attachment_type', ServiceReportAttachment::TYPE_SIGNATURE)
                        ->where('revision', $report->revision);
                });
            })
            ->get()
            ->map(fn (ServiceReportAttachment $attachment) => [
                'id' => $attachment->id,
                'type' => $attachment->attachment_type,
                'revision' => (int) $attachment->revision,
                'signature_role' => $attachment->signature_role,
                'original_filename' => $attachment->original_filename,
                'mime_type' => $attachment->mime_type,
                'caption' => $attachment->caption,
                'sort_order' => (int) $attachment->sort_order,
                'captured_at' => $attachment->captured_at?->toIso8601String(),
                'uploaded_by' => $attachment->uploaded_by,
            ])
            ->values()
            ->all();

        return [
            'schema_version' => 1,
            'captured_at' => now()->toIso8601String(),
            'report' => [
                'id' => $report->id,
                'reference_number' => $report->reference_number,
                'project_id' => $report->project_id,
                'deployment_id' => $report->deployment_id,
                'created_by' => $report->created_by,
                'creator_name' => $report->creator?->name,
                'foreman_id' => $report->foreman_id,
                'foreman_name' => $report->foreman?->name,
                'report_type' => $report->report_type,
                'report_date' => $report->report_date?->format('Y-m-d'),
                'sequence' => (int) $report->sequence,
                'revision' => (int) $report->revision,
                'status' => $report->status,
                'submitted_at' => $report->submitted_at?->toIso8601String(),
                'project_snapshot' => $report->project_snapshot ?? [],
                'crew_snapshot' => $report->crew_snapshot ?? [],
                ...array_intersect_key(
                    $data,
                    array_flip($report->getFillable())
                ),
            ],
            'activities' => $report->activities->map(fn ($activity) => [
                'id' => $activity->id,
                'activity_name' => $activity->activity_name,
                'description' => $activity->description,
                'quantity' => $activity->quantity,
                'unit' => $activity->unit,
                'accomplishment' => $activity->accomplishment,
                'remarks' => $activity->remarks,
                'sort_order' => (int) $activity->sort_order,
            ])->values()->all(),
            'progress' => $progress,
            'attachments' => $attachments,
        ];
    }

    /**
     * Reviews use the submitted snapshot, not a new interpretation of
     * the live project, current worker roster or Gantt chart.
     */
    public function submittedRevision(ServiceReport $report): array
    {
        $log = $report->reviewLogs()
            ->forRevision((int) $report->revision)
            ->submissions()
            ->reorder('id', 'desc')
            ->first();

        if (! $log || ! $log->hasSnapshot()) {
            throw ValidationException::withMessages([
                'service_report' => 'The submitted revision snapshot is missing. Verify the report history before reviewing it.',
            ]);
        }

        return $log->snapshot;
    }
}
