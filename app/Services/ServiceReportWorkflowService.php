<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\ServiceReportReviewLog;
use App\Models\User;
use Closure;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class ServiceReportWorkflowService
{
    public function __construct(
        private readonly ServiceReportCreationService $creation,
        private readonly ServiceReportValidationService $validation,
        private readonly ServiceReportSnapshotService $snapshots,
    ) {}

    // ==========================================
    // SAVE DRAFT / RETURNED REVISION
    // ==========================================

    /**
     * Only validated editable fields are persisted. Omitted sections
     * remain unchanged. The activities array, when sent, is the full list.
     */
    public function saveDraft(
        User $actor,
        int $reportId,
        int $expectedRevision,
        array $input,
    ): ServiceReport {
        return $this->withLockedReport($actor, $reportId,
            function (ServiceReport $report) use ($actor, $expectedRevision, $input) {
                $this->assertRevision($report, $expectedRevision);
                $this->creation->authorizeEdit($actor, $report);

                $validated = $this->validation->validateDraft($report, $input);
                $report->fill(Arr::only($validated, $report->getFillable()));

                if (array_key_exists('crew', $validated)) {
                    $this->updateCrew($report, $validated['crew']);
                }

                if (array_key_exists('activities', $validated)) {
                    $this->updateActivities($report, $validated['activities']);
                }

                $report->save();

                return $this->fresh($report);
            });
    }

    private function updateCrew(ServiceReport $report, array $updates): void
    {
        $byWorker = collect($updates)->keyBy(fn ($row) => (int) $row['worker_id']);

        // Names, IDs and assignments come from the stored deployment
        // roster. The client cannot replace them with arbitrary people.
        $crew = collect($report->crew_snapshot ?? [])->map(function ($worker) use ($byWorker) {
            $update = $byWorker->get((int) $worker['worker_id']);

            if ($update !== null) {
                $worker['attendance_status'] = $update['attendance_status'];
                // Clear prior fitness if a worker did not attend.
                $worker['fitness_status'] = in_array(
                    $update['attendance_status'], ['present', 'late'], true
                )
                    ? (array_key_exists('fitness_status', $update) ? $update['fitness_status'] : ($worker['fitness_status'] ?? null))
                    : null;
            }

            return $worker;
        })->values()->all();

        $report->forceFill(['crew_snapshot' => $crew]);
    }

    private function updateActivities(ServiceReport $report, array $rows): void
    {
        $existing = $report->activities()->lockForUpdate()->get()->keyBy('id');
        $kept = [];

        // Validate ownership before changing the existing rows.
        foreach ($rows as $index => $row) {
            if (isset($row['id']) && ! $existing->has((int) $row['id'])) {
                $this->fail('activities.'.$index.'.id', 'This activity does not belong to the report.');
            }
        }

        foreach (array_values($rows) as $index => $row) {
            $attributes = [
                'activity_name' => $row['activity_name'],
                'description' => $row['description'] ?? null,
                'quantity' => $row['quantity'] ?? null,
                'unit' => $row['unit'] ?? null,
                'accomplishment' => $row['accomplishment'] ?? null,
                'remarks' => $row['remarks'] ?? null,
                'sort_order' => $index,
            ];

            if (isset($row['id'])) {
                $activity = $existing->get((int) $row['id']);
                $activity->fill($attributes)->save();
            } else {
                $activity = $report->activities()->create($attributes);
            }

            $kept[] = (int) $activity->id;
        }

        // Removed editable activity rows are absent from the new revision.
        // Previously submitted activities remain in the immutable snapshot.
        foreach ($existing as $activity) {
            if (! in_array((int) $activity->id, $kept, true)) {
                $activity->delete();
            }
        }
    }

    // ==========================================
    // SUBMIT / RESUBMIT
    // ==========================================

    /**
     * The optional callback is an INTERNAL server integration point,
     * never request data. It is mandatory for Installation daily reports
     * until the existing Gantt/planned-activity source is connected.
     *
     * Callback signature:
     * fn(ServiceReport $report): array returning:
     * [
     *     'has_planned_activities' => bool,
     *     'verified' => bool,
     *     'snapshot' => array|null,
     * ]
     *
     * Project and report locks are held while this callback executes.
     */
    public function submit(
        User $actor,
        int $reportId,
        int $expectedRevision,
        ?Closure $resolveProgress = null,
    ): ServiceReport {
        return $this->withLockedReport($actor, $reportId,
            function (ServiceReport $report) use ($actor, $expectedRevision, $resolveProgress) {
                $this->assertRevision($report, $expectedRevision);
                $this->creation->authorizeEdit($actor, $report);

                $progress = $this->submissionProgress($report, $resolveProgress);

                $this->validation->validateSubmission(
                    $report,
                    $progress['has_planned_activities'],
                    $progress['verified'],
                );

                $before = $report->status;
                $action = $report->isReturned()
                    ? ServiceReportReviewLog::ACTION_RESUBMITTED
                    : ServiceReportReviewLog::ACTION_SUBMITTED;

                $report->forceFill([
                    'status' => ServiceReport::STATUS_SUBMITTED,
                    'submitted_at' => now(),
                    'reviewed_at' => null,
                    'reviewed_by' => null,
                    'review_note' => null,
                    'approved_at' => null,
                    'returned_at' => null,
                ])->save();

                $snapshot = $this->snapshots->capture(
                    $report, $progress['snapshot']
                );

                $this->log(
                    $report, $actor, $action, $before,
                    ServiceReport::STATUS_SUBMITTED,
                    (int) $report->revision, null, $snapshot,
                );

                return $this->fresh($report);
            });
    }

    private function submissionProgress(ServiceReport $report, ?Closure $resolve): array
    {
        if (! $report->isProgressEligibleJob()) {
            return [
                'has_planned_activities' => false,
                'verified' => false,
                'snapshot' => null,
            ];
        }

        // Never guess that a project has no plan simply because its Gantt
        // integration is not installed. Prevent incorrect submissions.
        if ($resolve === null) {
            $this->fail('progress', 'The project activity progress integration has not been configured.');
        }

        $result = $resolve($report);

        if (! is_array($result)
            || ! is_bool($result['has_planned_activities'] ?? null)
            || ! is_bool($result['verified'] ?? null)
            || ! array_key_exists('snapshot', $result)
            || ($result['snapshot'] !== null && ! is_array($result['snapshot']))) {
            $this->fail('progress', 'The project activity progress could not be verified.');
        }

        if ($result['has_planned_activities']
            && $result['verified']
            && empty($result['snapshot'])) {
            $this->fail('progress', 'Verified activity progress must include its recorded values.');
        }

        if (! $result['has_planned_activities'] && $result['snapshot'] !== null) {
            $this->fail('progress', 'Progress cannot be recorded without planned project activities.');
        }

        return $result;
    }

    // ==========================================
    // PM RETURN FOR CORRECTION
    // ==========================================

    public function returnForRevision(
        User $actor,
        int $reportId,
        int $expectedRevision,
        string $reason,
        bool $withdraw = false,
    ): ServiceReport {
        return $this->withLockedReport($actor, $reportId,
            function (ServiceReport $report) use ($actor, $expectedRevision, $reason, $withdraw) {
                $this->assertRevision($report, $expectedRevision);
                if ($withdraw) {
                    abort_unless(in_array((int) $actor->id, [(int) $report->created_by, (int) $report->foreman_id], true), 403);
                    if (! $report->isAwaitingReview()) {
                        $this->fail('service_report', 'Only reports awaiting PM review can be reopened.');
                    }
                    $reason = 'Reopened by report owner for editing.';
                } else {
                    $this->creation->authorizeReview($actor, $report);
                }

                $notes = Validator::make(
                    ['reason' => trim($reason)],
                    ['reason' => ['required', 'string', 'max:10000']]
                )->validate();

                $snapshot = $this->snapshots->submittedRevision($report);
                $revision = (int) $report->revision;

                // Record the PM decision against the submitted revision.
                $this->log(
                    $report, $actor, ServiceReportReviewLog::ACTION_RETURNED,
                    ServiceReport::STATUS_SUBMITTED, ServiceReport::STATUS_RETURNED,
                    $revision, $notes['reason'], $snapshot,
                );

                // A returned report is editable under the next revision
                // of the SAME report ID and reference number.
                $signOff = $report->sign_off ?? [];

                foreach (array_keys(ServiceReportValidationService::SIGN_OFF_ROLES) as $role) {
                    if (isset($signOff[$role])) {
                        $signOff[$role]['confirmed'] = false;
                    }
                }

                $report->forceFill([
                    'status' => ServiceReport::STATUS_RETURNED,
                    'revision' => $revision + 1,
                    'sign_off' => $signOff,
                    'submitted_at' => null,
                    'reviewed_at' => $withdraw ? null : now(),
                    'reviewed_by' => $withdraw ? null : $actor->id,
                    'review_note' => $notes['reason'],
                    'returned_at' => now(),
                    'approved_at' => null,
                ])->save();

                // Previous signatures are retained under their old
                // revision; no copied signature can sign the new one.
                return $this->fresh($report);
            });
    }

    // ==========================================
    // PM APPROVAL
    // ==========================================

    public function approve(
        User $actor,
        int $reportId,
        int $expectedRevision,
        ?string $note = null,
    ): ServiceReport {
        return $this->withLockedReport($actor, $reportId,
            function (ServiceReport $report) use ($actor, $expectedRevision, $note) {
                $this->assertRevision($report, $expectedRevision);
                $this->creation->authorizeReview($actor, $report);

                $notes = Validator::make(
                    ['note' => $note === null ? null : trim($note)],
                    ['note' => ['nullable', 'string', 'max:10000']]
                )->validate();

                $this->validation->validateApproval($report);
                foreach (['Internal', 'Client'] as $audience) {
                    $signedPdf = $report->attachments()
                        ->where('revision', $report->revision)
                        ->where('attachment_type', 'document')
                        ->where('caption', 'Finalized signed '.$audience.' PDF')
                        ->where('file_path', 'like', 'service-reports/'.$report->id.'/signed-pdfs/%')
                        ->first();

                    if (! $signedPdf || ! $signedPdf->fileExists()) {
                        $this->fail(
                            'signed_pdf',
                            'The finalized signed PDFs are missing. Ask the report owner to reopen the submitted report and retry PDF finalization.'
                        );
                    }
                }
                $snapshot = $this->snapshots->submittedRevision($report);

                $report->forceFill([
                    'status' => ServiceReport::STATUS_APPROVED,
                    'reviewed_by' => $actor->id,
                    'reviewed_at' => now(),
                    'approved_at' => now(),
                    'review_note' => filled($notes['note'] ?? null)
                        ? $notes['note']
                        : null,
                ])->save();

                $this->log(
                    $report, $actor, ServiceReportReviewLog::ACTION_APPROVED,
                    ServiceReport::STATUS_SUBMITTED, ServiceReport::STATUS_APPROVED,
                    (int) $report->revision, $report->review_note, $snapshot,
                );

                // Daily/commissioning documentation is independent of
                // automatic lifecycle advancement or project completion.
                return $this->fresh($report);
            });
    }

    // ==========================================
    // TRANSACTION, REVISION AND AUDIT HELPERS
    // ==========================================

    /**
     * All writers (including later attachment/progress services) must
     * acquire locks in the same order: project first, report second.
     */
    private function withLockedReport(User $actor, int $reportId, Closure $callback): ServiceReport
    {
        $initial = ServiceReport::query()->findOrFail($reportId);
        $this->creation->authorizeView($actor, $initial);

        return DB::transaction(function () use ($actor, $reportId, $initial, $callback) {
            Project::query()->whereKey($initial->project_id)->lockForUpdate()->firstOrFail();

            $report = ServiceReport::query()
                ->where('project_id', $initial->project_id)
                ->lockForUpdate()
                ->findOrFail($reportId);

            $this->creation->authorizeView($actor, $report);

            return $callback($report);
        }, 3);
    }

    private function assertRevision(ServiceReport $report, int $expectedRevision): void
    {
        if ((int) $report->revision !== $expectedRevision) {
            $this->fail('revision', 'A newer report revision exists. Refresh the report before continuing.');
        }
    }

    private function log(
        ServiceReport $report,
        User $actor,
        string $action,
        string $from,
        string $to,
        int $revision,
        ?string $remarks,
        array $snapshot,
    ): void {
        $report->reviewLogs()->create([
            'performed_by' => $actor->id,
            'revision' => $revision,
            'action' => $action,
            'from_status' => $from,
            'to_status' => $to,
            'remarks' => $remarks,
            'snapshot' => $snapshot,
            'occurred_at' => now(),
        ]);
    }

    private function fresh(ServiceReport $report): ServiceReport
    {
        // A caller must serialize attachments through an authorized
        // resource; do not return private storage paths to the browser.
        return $report->fresh([
            'activities',
            'creator:id,name',
            'foreman:id,name',
            'reviewer:id,name',
        ]);
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
