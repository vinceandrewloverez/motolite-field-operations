<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ToolboxTalk extends Model
{
    use HasFactory;

    protected $fillable = ['reference_number', 'category', 'project_id', 'deployment_id', 'created_by', 'foreman_id', 'conducted_by', 'reviewed_by', 'briefing_date', 'start_time', 'end_time', 'location', 'work_phase', 'site_type', 'latitude', 'longitude', 'safety_topics', 'other_topic', 'key_points', 'work_scope', 'lessons_learned', 'hazards', 'additional_controls', 'ppe_assessment', 'work_permits', 'nearest_hospital', 'hospital_contact', 'emergency_contacts', 'observations', 'near_misses', 'follow_up_actions', 'signed_at', 'status', 'is_late', 'late_reason', 'submitted_at', 'reviewed_at'];

    protected function casts(): array
    {
        return ['briefing_date' => 'date:Y-m-d', 'latitude' => 'decimal:7', 'longitude' => 'decimal:7', 'safety_topics' => 'array', 'hazards' => 'array', 'ppe_assessment' => 'array', 'work_permits' => 'array', 'emergency_contacts' => 'array', 'is_late' => 'boolean', 'signed_at' => 'datetime', 'submitted_at' => 'datetime', 'reviewed_at' => 'datetime'];
    }

    public const PPE_ITEMS = ['Hard hat', 'Safety glasses', 'Cut-resistant gloves', 'Insulated gloves (electrical)', 'Safety shoes', 'Hi-vis vest', 'Full-body harness and lanyard', 'Arc-rated clothing', 'Hearing protection', 'Sun protection / long sleeves', 'Dust mask'];

    public const PERMIT_ITEMS = ['Work at height', 'Electrical / LOTO', 'Hot work', 'Excavation', 'Lifting plan', 'Confined space'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function deployment(): BelongsTo
    {
        return $this->belongsTo(Deployment::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function foreman(): BelongsTo
    {
        return $this->belongsTo(User::class, 'foreman_id');
    }

    public function conductor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'conducted_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(ToolboxTalkAttendance::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(ToolboxTalkAttachment::class);
    }

    public function isSiteToolbox(): bool
    {
        return $this->category === 'site';
    }

    public function isGeneralToolbox(): bool
    {
        return $this->category === 'general';
    }

    public function isDraft(): bool
    {
        return $this->status === 'draft';
    }

    public function isSubmitted(): bool
    {
        return $this->submitted_at !== null && in_array($this->status, ['submitted', 'reviewed', 'approved'], true);
    }

    public function isReviewed(): bool
    {
        return $this->reviewed_at !== null;
    }

    public function isEditable(): bool
    {
        return $this->isDraft() && $this->submitted_at === null;
    }

    public function isScheduledWorkingDate(): bool
    {
        return $this->isSiteToolbox() && $this->briefing_date && $this->deployment && (int) $this->deployment->project_id === (int) $this->project_id && $this->deployment->requiresToolboxTalk($this->briefing_date->format('Y-m-d'));
    }

    public function isFutureBriefing(): bool
    {
        return $this->briefing_date !== null && $this->briefing_date->format('Y-m-d') > now('Asia/Manila')->toDateString();
    }

    public function isOverdue(): bool
    {
        return $this->isScheduledWorkingDate() && ! $this->isSubmitted() && $this->briefing_date->format('Y-m-d') < now('Asia/Manila')->toDateString();
    }

    public function requiresLateReason(): bool
    {
        return $this->isOverdue();
    }

    public function displayStatus(): string
    {
        return $this->isSubmitted() ? 'submitted' : ($this->isOverdue() && $this->isDraft() ? 'overdue_draft' : $this->status);
    }

    public function hasSafetyTopics(): bool
    {
        return count(array_filter($this->safety_topics ?? [], fn ($v) => is_string($v) && trim($v) !== '')) > 0 || filled($this->other_topic);
    }

    public function attendanceSummary(): array
    {
        $records = $this->attendances()->get();
        $result = ['total' => $records->count()];
        foreach (['present', 'absent', 'late', 'excused', 'unmarked'] as $status) {
            $result[$status] = $records->where('attendance_status', $status)->count();
        }
        $result['visitors'] = $records->where('participant_type', 'visitor')->count();

        return $result;
    }

    public function hasCompleteAttendance(): bool
    {
        $records = $this->attendances()->get();
        if ($records->isEmpty() || $records->contains(fn ($r) => ! in_array($r->attendance_status, ['present', 'absent', 'late', 'excused'], true))) {
            return false;
        }
        if ($this->isSiteToolbox()) {
            if (! $this->deployment) {
                return false;
            }
            $assigned = $this->deployment->workers()->pluck('workers.id')->all();
            if (! $assigned || array_diff($assigned, $records->where('participant_type', 'worker')->pluck('worker_id')->filter()->all())) {
                return false;
            }
        }

        return $records->contains(fn ($r) => in_array($r->attendance_status, ['present', 'late'], true));
    }

    public function photoCount(): int
    {
        return $this->attachments()->where('attachment_type', 'photo')->count();
    }

    public function hasPhotoEvidence(): bool
    {
        return $this->photoCount() > 0;
    }

    public function ppeSummary(): array
    {
        $attendees = $this->attendances()->whereIn('attendance_status', ['present', 'late'])->get();
        $rows = collect($this->ppe_assessment ?? [])->filter(fn ($r) => ! empty($r['attendance_id']))->groupBy('attendance_id');
        $summary = ['attendees' => $attendees->count(), 'assessed' => 0, 'fully_compliant' => 0, 'noncompliant' => 0, 'not_assessed' => 0, 'unresolved' => 0];
        foreach ($attendees as $attendee) {
            $items = ($rows->get($attendee->id) ?? collect())->keyBy('item');
            $complete = true;
            $bad = false;
            $unresolved = false;
            $anyCompliant = false;
            foreach (self::PPE_ITEMS as $item) {
                $row = $items->get($item, []);
                $status = $row['status'] ?? 'unmarked';
                if (! in_array($status, ['compliant', 'non_compliant', 'not_applicable'], true)) {
                    $complete = false;
                }
                if ($status === 'compliant') {
                    $anyCompliant = true;
                }
                if ($status === 'non_compliant') {
                    $bad = true;
                    if (empty($row['resolved']) || ! filled($row['corrective_action'] ?? null)) {
                        $unresolved = true;
                    }
                }
            }
            $summary['assessed'] += (int) $complete;
            $summary['not_assessed'] += (int) ! $complete;
            $summary['fully_compliant'] += (int) ($complete && ! $bad && $anyCompliant);
            $summary['noncompliant'] += (int) $bad;
            $summary['unresolved'] += (int) $unresolved;
        }

        return $summary;
    }
}
