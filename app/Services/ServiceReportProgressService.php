<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class ServiceReportProgressService
{
    private const PLAN = 'project_planned_activities';
    private const ENTRIES = 'service_report_progress_entries';

    // Percentage precision: four decimal places; 100% = 1,000,000.
    private const FULL = 1000000;

    public function __construct(
        private readonly ServiceReportCreationService $creation,
    ) {}

    // ==========================================
    // PLANNER: PROJECT ACTIVITY PLAN
    // ==========================================

    public function plan(int $projectId): Collection
    {
        return DB::table(self::PLAN)
            ->where('project_id', $projectId)
            ->orderBy('sort_order')->orderBy('id')->get();
    }

    public function savePlan(User $actor, int $projectId, array $activities): array
    {
        $this->creation->authorizeRole($actor);
        abort_unless($this->creation->role($actor) === 'project_planner', 403);

        $validated = Validator::make(['activities' => $activities], [
            'activities' => ['present', 'array', 'max:200'],
            'activities.*' => ['array:id,activity_name,planned_start_date,planned_end_date,weight'],
            'activities.*.id' => ['nullable', 'integer', 'min:1', 'distinct'],
            'activities.*.activity_name' => ['required', 'string', 'max:255'],
            'activities.*.planned_start_date' => ['required', 'date_format:Y-m-d'],
            'activities.*.planned_end_date' => ['required', 'date_format:Y-m-d'],
            'activities.*.weight' => ['required', 'numeric', 'gt:0', 'max:100', 'regex:/^\d{1,3}(?:\.\d{1,4})?$/'],
        ])->validate()['activities'];

        $weight = 0;
        foreach ($validated as $i => $row) {
            $weight += $this->units($row['weight']);
            if ($row['planned_end_date'] < $row['planned_start_date']) {
                $this->fail('activities.'.$i.'.planned_end_date', 'End date must not precede the start date.');
            }
        }
        if ($validated !== [] && $weight !== self::FULL) {
            $this->fail('activities', 'The activity weights must add up to exactly 100%.');
        }

        return DB::transaction(function () use ($actor, $projectId, $validated) {
            Project::query()->whereKey($projectId)->lockForUpdate()->firstOrFail();

            $existing = $this->plan($projectId)->keyBy('id');
            $ids = collect($validated)->pluck('id')->filter()->map(fn ($id) => (int) $id)->all();
            foreach ($ids as $id) {
                if (! $existing->has($id)) {
                    $this->fail('activities', 'A planned activity belongs to another project or no longer exists.');
                }
            }

            // After a plan has been used in a submitted revision, keep
            // its activity IDs and weights stable. Names and schedule
            // dates may still be corrected; submitted snapshots preserve
            // their original names, dates and weights.
            $historyExists = DB::table(self::ENTRIES.' as pe')
                ->join('service_reports as sr', 'sr.id', '=', 'pe.service_report_id')
                ->where('sr.project_id', $projectId)
                ->where(function ($q) {
                    $q->whereIn('sr.status', ['submitted', 'approved'])
                        ->orWhereColumn('pe.revision', '<', 'sr.revision');
                })->exists();

            if ($historyExists) {
                if (count($validated) !== $existing->count() || count($ids) !== $existing->count()) {
                    $this->fail('activities', 'Previously reported activities cannot be added or removed from this baseline.');
                }
                foreach ($validated as $i => $row) {
                    if ($this->units($row['weight']) !== $this->units($existing->get((int) $row['id'])->weight)) {
                        $this->fail('activities.'.$i.'.weight', 'Keep the reported baseline weight; schedule and name corrections are still allowed.');
                    }
                }
            }

            // Remove only unused draft plan rows; no submitted record is deleted.
            foreach ($existing as $id => $old) {
                if (! in_array((int) $id, $ids, true)) {
                    if (DB::table(self::ENTRIES)->where('project_planned_activity_id', $id)->exists()) {
                        $this->fail('activities', 'An activity with recorded progress cannot be removed.');
                    }
                    DB::table(self::PLAN)->where('id', $id)->delete();
                }
            }

            foreach (array_values($validated) as $i => $row) {
                $fields = [
                    'activity_name' => trim($row['activity_name']),
                    'planned_start_date' => $row['planned_start_date'],
                    'planned_end_date' => $row['planned_end_date'],
                    'weight' => $row['weight'],
                    'sort_order' => $i,
                    'updated_at' => now(),
                ];
                if (isset($row['id'])) {
                    DB::table(self::PLAN)->where('id', (int) $row['id'])->update($fields);
                } else {
                    DB::table(self::PLAN)->insert([
                        ...$fields,
                        'project_id' => $projectId,
                        'created_by' => $actor->id,
                        'created_at' => now(),
                    ]);
                }
            }

            return $this->plan($projectId)->all();
        }, 3);
    }

    // ==========================================
    // REPORT DRAFT PROGRESS
    // ==========================================

    /** Distinct project working dates, not calendar days or crew-days. */
    private function workingDates(ServiceReport $report): array
    {
        $dates = [];
        $schedules = DB::table('deployments')->where('project_id', $report->project_id)
            ->whereIn('status', ['ready', 'deployed', 'completed'])->pluck('working_dates');
        foreach ($schedules as $schedule) {
            $working = is_array($schedule) ? $schedule : json_decode((string) $schedule, true);
            foreach (is_array($working) ? $working : [] as $date) {
                if (is_string($date) && preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date)) {
                    $dates[$date] = true;
                }
            }
        }
        $dates = array_keys($dates);
        sort($dates, SORT_STRING);
        return $dates;
    }

    /** Allocate exactly 100% in integer units, including rounding remainder. */
    private function scheduledPercent(object $activity, array $workingDates, string $reportDate): array
    {
        $days = array_values(array_unique(array_filter($workingDates, fn ($date) =>
            $date >= $activity->planned_start_date && $date <= $activity->planned_end_date)));
        sort($days, SORT_STRING);
        $count = count($days);
        if ($count === 0) {
            return ['today' => null, 'cumulative' => null];
        }
        $base = intdiv(self::FULL, $count);
        $remainder = self::FULL % $count;
        $today = $cumulative = 0;
        foreach ($days as $i => $day) {
            $units = $base + ($i < $remainder ? 1 : 0);
            if ($day === $reportDate) $today = $units;
            if ($day <= $reportDate) $cumulative += $units;
        }
        return ['today' => $today / 10000, 'cumulative' => $cumulative / 10000];
    }

    public function forReport(ServiceReport $report): array
    {
        if (! $report->isProgressEligibleJob()) {
            return ['visible' => false, 'has_planned_activities' => false, 'activities' => []];
        }

        // A submitted or approved report is rendered from its recorded
        // progress snapshot, even if a plan was created or rescheduled later.
        if (! $report->isEditable()) {
            $log = $report->reviewLogs()->forRevision((int) $report->revision)
                ->submissions()->reorder('id', 'desc')->first();
            $snapshot = $log?->snapshot['progress'] ?? null;

            return [
                'visible' => is_array($snapshot),
                'has_planned_activities' => is_array($snapshot),
                'snapshot' => $snapshot,
                'activities' => collect($snapshot['activities'] ?? [])->map(fn ($row) => [
                    'id' => $row['activity_id'],
                    'activity_name' => $row['name'],
                    'weight' => $row['weight'],
                    'planned_start_date' => $row['planned_start_date'],
                    'planned_end_date' => $row['planned_end_date'],
                    'planned_percent' => $row['planned_percent'],
                    'planned_cumulative_percent' => $row['planned_cumulative_percent'] ?? null,
                    'previous_actual_percent' => $row['previous_actual_percent'] ?? null,
                    'actual_percent' => $row['actual_percent'],
                    'saved_for_revision' => true,
                ])->values()->all(),
            ];
        }

        $plan = $this->plan((int) $report->project_id);
        $current = $this->entries($report)->keyBy('project_planned_activity_id');
        $workingDates = $this->workingDates($report);
        $reportDate = $report->report_date->format('Y-m-d');
        $priorActual = $this->otherReportedEntries($report)->where('sr.report_date', '<', $reportDate)
            ->selectRaw('pe.project_planned_activity_id AS activity_id, SUM(pe.actual_percent) AS actual')
            ->groupBy('pe.project_planned_activity_id')->get()->keyBy('activity_id');

        // Returned reports may display the previous revision as editable
        // suggestions. They still require saving under the new revision.
        $previous = $report->isReturned() && $report->revision > 1
            ? $this->entries($report, (int) $report->revision - 1)->keyBy('project_planned_activity_id')
            : collect();

        return [
            'visible' => $plan->isNotEmpty(),
            'has_planned_activities' => $plan->isNotEmpty(),
            'activities' => $plan->map(function ($activity) use ($current, $previous, $workingDates, $reportDate, $priorActual) {
                $saved = $current->get($activity->id);
                $suggestion = $saved ?? $previous->get($activity->id);
                $scheduled = $this->scheduledPercent($activity, $workingDates, $reportDate);
                return [
                    'id' => (int) $activity->id,
                    'activity_name' => $activity->activity_name,
                    'weight' => (float) $activity->weight,
                    'planned_start_date' => $activity->planned_start_date,
                    'planned_end_date' => $activity->planned_end_date,
                    'planned_percent' => $scheduled['today'],
                    'planned_cumulative_percent' => $scheduled['cumulative'],
                    'previous_actual_percent' => (float) ($priorActual->get($activity->id)?->actual ?? 0),
                    'actual_percent' => $suggestion?->actual_percent,
                    'saved_for_revision' => $saved !== null && $scheduled['today'] !== null
                        && $saved->planned_percent !== null
                        && $this->units($saved->planned_percent) === $this->units($scheduled['today']),
                ];
            })->values()->all(),
        ];
    }

    public function save(User $actor, int $reportId, int $revision, array $rows): array
    {
        $initial = ServiceReport::query()->findOrFail($reportId);
        $this->creation->authorizeView($actor, $initial);

        $validated = Validator::make(['progress' => $rows], [
            'progress' => ['present', 'array', 'max:200'],
            'progress.*' => ['array:activity_id,planned_percent,actual_percent'],
            'progress.*.activity_id' => ['required', 'integer', 'min:1', 'distinct'],
            // Accepted for older clients, but never used as the source of planned progress.
            'progress.*.planned_percent' => ['sometimes', 'nullable', 'numeric', 'between:0,100'],
            'progress.*.actual_percent' => ['present', 'nullable', 'numeric', 'between:0,100', 'regex:/^\d{1,3}(?:\.\d{1,4})?$/'],
        ])->validate()['progress'];

        return DB::transaction(function () use ($actor, $initial, $revision, $validated) {
            Project::query()->whereKey($initial->project_id)->lockForUpdate()->firstOrFail();
            $report = ServiceReport::query()->lockForUpdate()->findOrFail($initial->id);
            $this->creation->authorizeEdit($actor, $report);
            if ((int) $report->revision !== $revision) {
                $this->fail('revision', 'Refresh the report before saving progress.');
            }
            if (! $report->isProgressEligibleJob()) {
                $this->fail('progress', 'Only daily Installation reports contain activity progress.');
            }

            $plan = $this->plan((int) $report->project_id)->keyBy('id');
            $workingDates = $this->workingDates($report);
            $reportDate = $report->report_date->format('Y-m-d');
            $ids = [];
            foreach ($validated as $i => $row) {
                $id = (int) $row['activity_id'];
                if (! $plan->has($id)) {
                    $this->fail('progress.'.$i.'.activity_id', 'Select a planned activity belonging to this project.');
                }
                $ids[] = $id;
                $key = [
                    'service_report_id' => $report->id,
                    'revision' => $revision,
                    'project_planned_activity_id' => $id,
                ];
                $fields = [
                    'planned_percent' => $this->scheduledPercent($plan->get($id), $workingDates, $reportDate)['today'],
                    'actual_percent' => $row['actual_percent'],
                    'recorded_by' => $actor->id,
                    'updated_at' => now(),
                ];
                if (DB::table(self::ENTRIES)->where($key)->exists()) {
                    DB::table(self::ENTRIES)->where($key)->update($fields);
                } else {
                    DB::table(self::ENTRIES)->insert([...$key, ...$fields, 'created_at' => now()]);
                }
            }

            // The sent array is the full current draft list. Historical
            // revisions are separate rows and are not removed.
            DB::table(self::ENTRIES)->where('service_report_id', $report->id)
                ->where('revision', $revision)
                ->whereNotIn('project_planned_activity_id', $ids)->delete();

            $this->assertCumulativeLimit($report);

            return $this->forReport($report);
        }, 3);
    }

    private function entries(ServiceReport $report, ?int $revision = null): Collection
    {
        return DB::table(self::ENTRIES)->where('service_report_id', $report->id)
            ->where('revision', $revision ?? $report->revision)->get();
    }

    // ==========================================
    // SERVER-SIDE SUBMISSION CHECK
    // ==========================================

    /**
     * Called only from ServiceReportWorkflowService with the project and
     * report row locked. Never accept verification flags from a browser.
     */
    public function verifyForSubmission(ServiceReport $report): array
    {
        $plan = $this->plan((int) $report->project_id);

        if (! $report->isProgressEligibleJob() || $plan->isEmpty()) {
            return ['has_planned_activities' => false, 'verified' => false, 'snapshot' => null];
        }

        $entries = $this->entries($report)->keyBy('project_planned_activity_id');

        $workingDates = $this->workingDates($report);
        $reportDate = $report->report_date->format('Y-m-d');
        foreach ($plan as $activity) {
            $entry = $entries->get($activity->id);
            $scheduled = $this->scheduledPercent($activity, $workingDates, $reportDate);
            if ($scheduled['today'] === null) {
                $this->fail('progress.'.$activity->id, 'No deployment working dates fall within '.$activity->activity_name.'. Ask the Planner to correct the schedule.');
            }
            if (! $entry || $entry->actual_percent === null) {
                $this->fail('progress.'.$activity->id, 'Record actual daily progress for '.$activity->activity_name.'. Enter 0 if no work was done.');
            }
            if ($entry->planned_percent === null || $this->units($entry->planned_percent) !== $this->units($scheduled['today'])) {
                $this->fail('progress.'.$activity->id, 'The planned schedule has changed. Save the report again before submitting.');
            }
        }

        $this->assertCumulativeLimit($report);

        return [
            'has_planned_activities' => true,
            'verified' => true,
            'snapshot' => $this->snapshot($report, $plan, $entries),
        ];
    }

    private function otherReportedEntries(ServiceReport $report)
    {
        return DB::table(self::ENTRIES.' as pe')
            ->join('service_reports as sr', 'sr.id', '=', 'pe.service_report_id')
            ->where('sr.project_id', $report->project_id)
            ->where('sr.report_type', 'daily')
            ->whereIn('sr.status', ['submitted', 'approved'])
            ->whereColumn('pe.revision', 'sr.revision')
            ->where('sr.id', '!=', $report->id);
    }

    private function assertCumulativeLimit(ServiceReport $report): void
    {
        // Include later submitted records too: a backdated report must
        // not push an activity's lifetime planned/actual totals above 100%.
        $totals = $this->otherReportedEntries($report)
            ->selectRaw('pe.project_planned_activity_id AS activity_id,
                SUM(pe.planned_percent) AS planned, SUM(pe.actual_percent) AS actual')
            ->groupBy('pe.project_planned_activity_id')->get()->keyBy('activity_id');

        $plan = $this->plan((int) $report->project_id)->keyBy('id');
        foreach ($this->entries($report) as $entry) {
            $id = $entry->project_planned_activity_id;
            $old = $totals->get($id);
            $name = trim((string) ($plan->get($id)?->activity_name ?? ''));
            $name = $name === '' ? 'Activity #'.$id : (function_exists('mb_convert_case')
                ? mb_convert_case($name, MB_CASE_TITLE, 'UTF-8')
                : ucwords(strtolower($name)));

            // Report actual progress first, because it is the editable field.
            $message = $this->cumulativeLimitMessage(
                $name, 'actual', $this->units($old?->actual), $this->units($entry->actual_percent)
            ) ?? $this->cumulativeLimitMessage(
                $name, 'planned', $this->units($old?->planned), $this->units($entry->planned_percent)
            );

            if ($message !== null) {
                $this->fail('progress.'.$id, $message);
            }
        }
    }

    private function cumulativeLimitMessage(string $name, string $kind, int $recorded, int $incoming): ?string
    {
        if ($recorded + $incoming <= self::FULL) {
            return null;
        }

        $previous = $this->displayPercent($recorded);
        $today = $this->displayPercent($incoming);
        $total = $this->displayPercent($recorded + $incoming);
        $remaining = $this->displayPercent(max(0, self::FULL - $recorded));

        $message = $name.' — '.ucfirst($kind).' progress limit exceeded. '
            .$previous.' already recorded in other submitted or approved reports; '
            .$today.' for this report would bring the total to '.$total.'. ';

        if ($recorded > self::FULL) {
            return $message.'Existing recorded progress already exceeds 100%. Ask the Planner to review the records.';
        }

        return $message.($kind === 'actual'
            ? 'Enter no more than '.$remaining.' additional actual progress.'
            : 'Only '.$remaining.' planned progress remains. Planned progress is automatic; ask the Planner to review the schedule.');
    }

    private function displayPercent(int $units): string
    {
        return rtrim(rtrim(number_format($units / 10000, 4, '.', ''), '0'), '.').'%';
    }

    private function snapshot(ServiceReport $report, Collection $plan, Collection $entries): array
    {
        $previous = $this->otherReportedEntries($report)
            ->where('sr.report_date', '<', $report->report_date->format('Y-m-d'))
            ->selectRaw('pe.project_planned_activity_id AS activity_id,
                SUM(pe.planned_percent) AS planned, SUM(pe.actual_percent) AS actual')
            ->groupBy('pe.project_planned_activity_id')->get()->keyBy('activity_id');

        $workingDates = $this->workingDates($report);
        $reportDate = $report->report_date->format('Y-m-d');
        $before = $planned = $actual = 0.0;
        $rows = $plan->map(function ($activity) use ($entries, $previous, $workingDates, $reportDate, &$before, &$planned, &$actual) {
            $entry = $entries->get($activity->id);
            $prior = $previous->get($activity->id);
            $weight = (float) $activity->weight / 100;
            $previousActual = (float) ($prior?->actual ?? 0);

            $before += $previousActual * $weight;
            $planned += (float) $entry->planned_percent * $weight;
            $actual += (float) $entry->actual_percent * $weight;

            return [
                'activity_id' => (int) $activity->id,
                'name' => $activity->activity_name,
                'planned_start_date' => $activity->planned_start_date,
                'planned_end_date' => $activity->planned_end_date,
                'weight' => (float) $activity->weight,
                'previous_actual_percent' => $previousActual,
                'planned_cumulative_percent' => $this->scheduledPercent($activity, $workingDates, $reportDate)['cumulative'],
                'planned_percent' => (float) $entry->planned_percent,
                'actual_percent' => (float) $entry->actual_percent,
                'updated_actual_percent' => round($previousActual + (float) $entry->actual_percent, 4),
            ];
        })->values()->all();

        return [
            'method' => 'weighted_daily_increments',
            'previous_basis' => 'earlier submitted and approved daily reports at submission time',
            'previous_cumulative' => round($before, 4),
            'planned_today' => round($planned, 4),
            'actual_today' => round($actual, 4),
            'updated_cumulative' => round($before + $actual, 4),
            'daily_target_achievement' => $planned > 0 ? round($actual / $planned * 100, 2) : null,
            'activities' => $rows,
        ];
    }

    // ==========================================
    // GANTT DATA: APPROVED REPORTS ONLY
    // ==========================================

    public function chartForProject(User $actor, int $projectId): array
    {
        $this->creation->authorizeRole($actor);
        if ($this->creation->role($actor) === 'foreman') {
            abort_unless(Project::query()->whereKey($projectId)
                ->whereHas('deployments', fn ($q) => $q->where('foreman_id', $actor->id))
                ->exists() || ServiceReport::query()->where('project_id', $projectId)
                    ->where('foreman_id', $actor->id)->exists(), 403);
        }
        Project::query()->findOrFail($projectId);

        $plan = $this->plan($projectId);
        $approved = DB::table(self::ENTRIES.' as pe')
            ->join('service_reports as sr', 'sr.id', '=', 'pe.service_report_id')
            ->where('sr.project_id', $projectId)
            ->where('sr.report_type', 'daily')
            ->where('sr.status', 'approved')
            ->whereColumn('pe.revision', 'sr.revision')
            ->select('pe.project_planned_activity_id', 'pe.planned_percent', 'pe.actual_percent', 'sr.report_date')
            ->orderBy('sr.report_date')->get();

        $weighted = 0.0;
        $activities = $plan->map(function ($row) use ($approved, &$weighted) {
            $records = $approved->where('project_planned_activity_id', $row->id)->values();
            $actual = $records->isNotEmpty() ? round((float) $records->sum('actual_percent'), 4) : null;
            $planned = $records->isNotEmpty() ? round((float) $records->sum('planned_percent'), 4) : null;
            if ($actual !== null) {
                $weighted += $actual * (float) $row->weight / 100;
            }

            return [
                'id' => (int) $row->id,
                'activity_name' => $row->activity_name,
                'planned_start_date' => $row->planned_start_date,
                'planned_end_date' => $row->planned_end_date,
                'weight' => (float) $row->weight,
                'planned_progress' => $planned,
                'actual_progress' => $actual,
                'daily_records' => $records->map(fn ($r) => [
                    'report_date' => $r->report_date,
                    'planned_percent' => (float) $r->planned_percent,
                    'actual_percent' => (float) $r->actual_percent,
                ])->all(),
            ];
        })->values()->all();

        return [
            'project_id' => $projectId,
            'has_plan' => $plan->isNotEmpty(),
            'approved_progress' => $approved->isEmpty() ? null : round($weighted, 4),
            'activities' => $activities,
        ];
    }

    private function units(mixed $value): int
    {
        return (int) round((float) ($value ?? 0) * 10000);
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
