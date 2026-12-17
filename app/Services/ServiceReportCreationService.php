<?php

namespace App\Services;

use App\Models\Deployment;
use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\ServiceReportReviewLog;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ServiceReportCreationService
{
    private const DEPLOYMENT_STATUSES = ['ready', 'deployed', 'completed'];

    /**
     * Open an existing daily report or create a new report.
     *
     * Commissioning always creates a separately numbered record.
     * The project row lock serializes numbering and daily creation.
     * Database unique indexes provide the additional concurrency guard.
     */
    public function start(
        User $actor,
        int $projectId,
        string $reportDate,
        string $reportType = ServiceReport::TYPE_DAILY,
        ?int $deploymentId = null
    ): ServiceReport {
        $this->authorizeRole($actor);

        Validator::make([
            'report_type' => $reportType,
            'report_date' => $reportDate,
        ], [
            'report_type' => ['required', Rule::in(ServiceReport::TYPES)],
            'report_date' => [
                'required',
                'date_format:Y-m-d',
                'before_or_equal:'.now('Asia/Manila')->toDateString(),
            ],
        ])->validate();

        return DB::transaction(function () use (
            $actor, $projectId, $reportDate, $reportType, $deploymentId
        ): ServiceReport {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($projectId);

            // Reopen existing daily documentation instead of duplicating
            // it, even if the operational schedule has since changed.
            if ($reportType === ServiceReport::TYPE_DAILY) {
                $existing = ServiceReport::query()
                    ->where('project_id', $project->id)
                    ->where('report_date', $reportDate)
                    ->daily()
                    ->lockForUpdate()
                    ->first();

                if ($existing) {
                    $this->authorizeView($actor, $existing);

                    if ($deploymentId !== null
                        && (int) $existing->deployment_id !== $deploymentId) {
                        $this->fail('report_date',
                            'A daily report already exists for this project and date. Open the existing report.');
                    }

                    return $existing;
                }
            }

            $deployment = $this->resolveDeployment(
                $actor,
                $project,
                $reportDate,
                $reportType,
                $deploymentId
            );

            // A commissioning report can be filed independently of a
            // Toolbox Talk. There is no Toolbox Talk prerequisite.
            $sequence = $reportType === ServiceReport::TYPE_DAILY
                ? 1
                : ((int) ServiceReport::query()
                    ->where('project_id', $project->id)
                    ->where('report_date', $reportDate)
                    ->commissioning()
                    ->max('sequence')) + 1;

            $prefix = $reportType === ServiceReport::TYPE_COMMISSIONING
                ? 'CR'
                : 'SR';

            $report = new ServiceReport();
            $report->forceFill([
                'reference_number' => $prefix.'-'.Str::ulid(),
                'project_id' => $project->id,
                'deployment_id' => $deployment?->id,
                'created_by' => $actor->id,
                'foreman_id' => $deployment?->foreman_id,
                'report_type' => $reportType,
                'report_date' => $reportDate,
                'sequence' => $sequence,
                'project_snapshot' => $this->projectSnapshot($project, $deployment),
                'crew_snapshot' => $this->crewSnapshot($deployment),
                'location' => $project->site_address,
                'status' => ServiceReport::STATUS_DRAFT,
                'revision' => 1,
            ])->save();

            $report->forceFill([
                'reference_number' => sprintf(
                    '%s-%s-%06d',
                    $prefix,
                    $report->report_date->format('ymd'),
                    $report->id
                ),
            ])->save();

            $report->reviewLogs()->create([
                'performed_by' => $actor->id,
                'revision' => 1,
                'action' => ServiceReportReviewLog::ACTION_CREATED,
                'from_status' => null,
                'to_status' => ServiceReport::STATUS_DRAFT,
                'occurred_at' => now(),
            ]);

            return $report->fresh();
        }, 3);
    }

    private function resolveDeployment(
        User $actor,
        Project $project,
        string $date,
        string $type,
        ?int $deploymentId
    ): ?Deployment {
        $deployment = null;

        if ($deploymentId !== null) {
            $deployment = Deployment::query()
                ->where('project_id', $project->id)
                ->lockForUpdate()
                ->findOrFail($deploymentId);

            $this->authorizeDeployment($actor, $deployment);

            if (! in_array($deployment->status, self::DEPLOYMENT_STATUSES, true)) {
                $this->fail('deployment_id', 'Select a confirmed, deployed or completed deployment.');
            }
        }

        if ($type === ServiceReport::TYPE_DAILY) {
            // Daily reports use the confirmed project working dates,
            // not Toolbox Talk availability, calendar weekdays or stage locks.
            if (! $deployment) {
                $candidates = Deployment::query()
                    ->where('project_id', $project->id)
                    ->whereIn('status', self::DEPLOYMENT_STATUSES)
                    ->when($this->role($actor) === 'foreman',
                        fn ($query) => $query->where('foreman_id', $actor->id))
                    ->lockForUpdate()
                    ->get()
                    ->filter(fn (Deployment $row) =>
                        $row->hasConfirmedWorkingSchedule()
                        && $row->isWorkingDate($date)
                    )->values();

                if ($candidates->count() !== 1) {
                    $this->fail('deployment_id', $candidates->isEmpty()
                        ? 'No confirmed working schedule covers this project and date.'
                        : 'Choose the deployment for this working date.');
                }

                $deployment = $candidates->first();
            }

            if (! $deployment->hasConfirmedWorkingSchedule()
                || ! $deployment->isWorkingDate($date)) {
                $this->fail('report_date', 'Select a confirmed working date for the project.');
            }
        }

        // Foreman access is tied to their assigned deployment.
        // A planner can file a project-level commissioning report.
        if ($this->role($actor) === 'foreman' && ! $deployment) {
            $this->fail('deployment_id', 'Select your assigned project deployment.');
        }

        return $deployment;
    }

    private function projectSnapshot(Project $project, ?Deployment $deployment): array
    {
        $snapshot = [
            'project_id' => $project->id,
            'project_code' => $project->project_code,
            'project_name' => $project->project_name,
            'deployment_code' => $deployment?->deployment_code,
            'foreman_name' => $deployment?->foreman?->name,
        ];

        // Use only the project's existing fields; absent values stay null.
        $attributes = $project->getAttributes();
        foreach ([
            'client_name', 'client_branch', 'site_address', 'job_type',
            'site_type', 'client_segment', 'classification', 'cluster',
            'system_type', 'pv_modules', 'inverters', 'batteries', 'capacity',
            'latitude', 'longitude',
        ] as $key) {
            if (array_key_exists($key, $attributes)) {
                $value = $project->getAttribute($key);
                $snapshot[$key] = $value instanceof \BackedEnum ? $value->value : $value;
            }
        }

        return $snapshot;
    }

    private function crewSnapshot(?Deployment $deployment): array
    {
        if (! $deployment) {
            return [];
        }

        return $deployment->workers()->get()->map(function ($worker) {
            $fields = $worker->getAttributes();

            return [
                'worker_id' => $worker->id,
                'worker_code' => $fields['worker_code'] ?? null,
                'name' => $worker->full_name
                    ?: trim(($fields['first_name'] ?? '').' '.($fields['last_name'] ?? '')),
                'position' => $fields['position'] ?? null,
                'company' => $fields['company'] ?? null,
                'attendance_status' => 'unmarked',
                'fitness_status' => null,
            ];
        })->values()->all();
    }

    public function role(User $actor): string
    {
        return $actor->role instanceof \BackedEnum
            ? (string) $actor->role->value
            : (string) $actor->role;
    }

    public function authorizeRole(User $actor): void
    {
        abort_unless(in_array($this->role($actor), ['project_planner', 'foreman'], true), 403);
    }

    public function authorizeDeployment(User $actor, Deployment $deployment): void
    {
        $this->authorizeRole($actor);

        if ($this->role($actor) === 'foreman') {
            abort_unless((int) $deployment->foreman_id === (int) $actor->id, 403);
        }
    }

    public function authorizeView(User $actor, ServiceReport $report): void
    {
        $this->authorizeRole($actor);

        if ($this->role($actor) === 'foreman') {
            // The assigned foreman recorded on the report is the
            // historical owner, not arbitrary current project personnel.
            abort_unless($report->foreman_id !== null
                && (int) $report->foreman_id === (int) $actor->id, 403);
        }
    }

    public function authorizeEdit(User $actor, ServiceReport $report): void
    {
        $this->authorizeView($actor, $report);

        if (! $report->isEditable()) {
            $this->fail('service_report', 'Only draft or returned reports can be edited.');
        }
    }

    public function authorizeReview(User $actor, ServiceReport $report): void
    {
        $this->authorizeView($actor, $report);
        abort_unless($this->role($actor) === 'project_planner', 403);

        if (! $report->isAwaitingReview()) {
            $this->fail('service_report', 'This report is not awaiting review.');
        }
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
