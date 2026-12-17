<?php

namespace App\Services;

use App\Models\Deployment;
use App\Models\ToolboxTalk;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

class ToolboxTalkScheduleService
{
    private const TIMEZONE = 'Asia/Manila';

    public const STATUSES = [
        'submitted' => ['label' => 'Submitted', 'color' => '#13803D'],
        'missing' => ['label' => 'Missing', 'color' => '#CE1026'],
        'overdue_draft' => ['label' => 'Overdue Draft', 'color' => '#CE1026'],
        'required' => ['label' => 'Required Today', 'color' => '#CA8A04'],
        'draft' => ['label' => 'Draft', 'color' => '#11166B'],
        'upcoming' => ['label' => 'Upcoming', 'color' => '#71717A'],
        'non_working' => ['label' => 'Non-working', 'color' => '#A1A1AA'],
        'not_configured' => ['label' => 'Schedule Not Configured', 'color' => '#CA8A04'],
        'cancelled' => ['label' => 'Cancelled', 'color' => '#71717A'],
    ];

    public function today(): string
    {
        return now(self::TIMEZONE)->toDateString();
    }

    public function isValidDate(string $date): bool
    {
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/D', $date)) {
            return false;
        }
        [$y, $m, $d] = array_map('intval', explode('-', $date));

        return checkdate($m, $d, $y);
    }

    public function findBriefing(Deployment $deployment, string $date): ?ToolboxTalk
    {
        return ToolboxTalk::query()->where('deployment_id', $deployment->id)
            ->where('category', 'site')->whereDate('briefing_date', $date)->first();
    }

    public function resolveStatus(Deployment $deployment, string $date, ?ToolboxTalk $talk = null): string
    {
        if ($talk?->isSubmitted()) {
            return 'submitted';
        }
        if ($deployment->isCancelled()) {
            return 'cancelled';
        }
        if (! $deployment->hasConfirmedWorkingSchedule()) {
            return 'not_configured';
        }
        if (! $deployment->isWorkingDate($date)) {
            return 'non_working';
        }
        if ($date < $this->today()) {
            return $talk?->isDraft() ? 'overdue_draft' : 'missing';
        }
        if ($date > $this->today()) {
            return 'upcoming';
        }

        return $talk?->isDraft() ? 'draft' : 'required';
    }

    public function resolveAction(string $status): ?string
    {
        return match ($status) {
            'submitted' => 'view', 'missing' => 'file_late',
            'overdue_draft', 'draft' => 'resume', 'required' => 'start', default => null,
        };
    }

    public function calendar(Deployment $deployment): array
    {
        if (! $deployment->deployment_date || ! $deployment->target_completion_date) {
            return [];
        }
        $start = CarbonImmutable::parse($deployment->deployment_date->format('Y-m-d'), self::TIMEZONE);
        $end = CarbonImmutable::parse($deployment->target_completion_date->format('Y-m-d'), self::TIMEZONE);
        $records = ToolboxTalk::query()->where('deployment_id', $deployment->id)->where('category', 'site')->get()
            ->keyBy(fn ($talk) => $talk->briefing_date->format('Y-m-d'));
        $calendar = [];
        for ($day = $start; $day->lessThanOrEqualTo($end); $day = $day->addDay()) {
            $date = $day->toDateString();
            $talk = $records->get($date);
            $status = $this->resolveStatus($deployment, $date, $talk);
            $calendar[] = [
                'date' => $date, 'day' => $day->format('D'), 'day_number' => $day->day,
                'month' => $day->format('M'), 'is_today' => $date === $this->today(),
                'is_working_day' => $deployment->isWorkingDate($date),
                'status' => $status, 'status_label' => self::STATUSES[$status]['label'],
                'status_color' => self::STATUSES[$status]['color'], 'action' => $this->resolveAction($status),
                'toolbox_talk_id' => $talk?->id, 'reference_number' => $talk?->reference_number,
                'submitted_at' => $talk?->submitted_at?->toIso8601String(), 'is_late' => $talk?->is_late ?? false,
                'requires_late_reason' => in_array($status, ['missing', 'overdue_draft'], true),
            ];
        }

        return $calendar;
    }

    public function compliance(Deployment $deployment): array
    {
        $calendar = collect($this->calendar($deployment));
        $configured = $deployment->hasConfirmedWorkingSchedule();
        $working = $calendar->filter(fn ($day) => $configured && $day['is_working_day']);
        $due = $working->filter(fn ($day) => $day['date'] <= $this->today());
        $submitted = $due->where('status', 'submitted')->count();
        $missing = $due->where('status', 'missing')->count();
        $overdueDrafts = $due->where('status', 'overdue_draft')->count();
        $total = $due->count();

        return [
            'schedule_configured' => $configured,
            'scheduled_working_days' => $configured ? $working->count() : null,
            'non_working_days' => $configured ? $calendar->where('is_working_day', false)->count() : null,
            'due_briefings' => $total, 'submitted' => $submitted, 'missing' => $missing,
            'overdue_drafts' => $overdueDrafts, 'overdue' => $missing + $overdueDrafts,
            'due_today' => $due->filter(fn ($day) => $day['is_today'] && $day['status'] !== 'submitted')->count(),
            'drafts' => $calendar->whereIn('status', ['draft', 'overdue_draft'])->count(),
            'upcoming' => $working->where('status', 'upcoming')->count(),
            'outstanding' => max(0, $total - $submitted),
            'compliance_percentage' => $configured && $total > 0 ? round($submitted / $total * 100, 2) : null,
            'has_overdue_requirements' => $missing + $overdueDrafts > 0,
            'all_due_briefings_submitted' => $configured && $total > 0 && $submitted === $total,
        ];
    }

    public function validateSiteDate(Deployment $deployment, string $date): void
    {
        if (! $this->isValidDate($date)) {
            $this->fail('briefing_date', 'Invalid Toolbox Talk date.');
        }
        if ($deployment->isCancelled()) {
            $this->fail('deployment', 'This deployment has been cancelled.');
        }
        if (! $deployment->hasConfirmedWorkingSchedule()) {
            $this->fail('deployment', 'A confirmed working schedule is required.');
        }
        if (! $deployment->isWorkingDate($date)) {
            $this->fail('briefing_date', 'This date is not a scheduled working day.');
        }
        if ($date > $this->today()) {
            $this->fail('briefing_date', 'Future Toolbox Talks cannot be filed yet.');
        }
    }

    public function requiresLateReason(string $date): bool
    {
        return $date < $this->today();
    }

    public function validateLateReason(string $date, ?string $reason): void
    {
        if ($this->requiresLateReason($date) && ! filled($reason)) {
            $this->fail('late_reason', 'Provide a reason for the late submission.');
        }
    }

    public function hasSubmittedBriefing(Deployment $deployment, string $date): bool
    {
        $talk = $this->findBriefing($deployment, $date);

        return $talk !== null && $talk->isSubmitted() && (int) $talk->project_id === (int) $deployment->project_id;
    }

    public function validateServiceReportDate(Deployment $deployment, string $date): void
    {
        $this->validateSiteDate($deployment, $date);
        if (! $this->hasSubmittedBriefing($deployment, $date)) {
            $this->fail('toolbox_talk', 'Submit the scheduled Site Toolbox Talk before submitting the Service Report.');
        }
    }

    public function workspace(Deployment $deployment): array
    {
        $deployment->loadMissing(['project', 'foreman', 'workers']);

        return [
            'deployment' => [
                'id' => $deployment->id, 'deployment_code' => $deployment->deployment_code,
                'project_id' => $deployment->project_id, 'project_code' => $deployment->project?->project_code,
                'project_name' => $deployment->project?->project_name, 'foreman_id' => $deployment->foreman_id,
                'foreman_name' => $deployment->foreman?->name,
                'start_date' => $deployment->deployment_date?->format('Y-m-d'),
                'end_date' => $deployment->target_completion_date?->format('Y-m-d'),
                'status' => $deployment->status, 'working_dates' => $deployment->scheduledWorkingDates(),
                'worker_count' => $deployment->workers->count(),
            ],
            'today' => $this->today(), 'calendar' => $this->calendar($deployment),
            'compliance' => $this->compliance($deployment),
        ];
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
