<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ServiceReport extends Model
{
    use HasFactory;

    public const TYPE_DAILY = 'daily';
    public const TYPE_COMMISSIONING = 'commissioning';

    public const TYPES = [
        self::TYPE_DAILY,
        self::TYPE_COMMISSIONING,
    ];

    public const STATUS_DRAFT = 'draft';
    public const STATUS_SUBMITTED = 'submitted';
    public const STATUS_RETURNED = 'returned';
    public const STATUS_APPROVED = 'approved';

    public const STATUSES = [
        self::STATUS_DRAFT,
        self::STATUS_SUBMITTED,
        self::STATUS_RETURNED,
        self::STATUS_APPROVED,
    ];

    public const OPTIONAL_TECHNICAL_JOB_TYPES = [
        'troubleshooting',
        'preventive maintenance',
        'checking / inspection',
        'back job',
        'reinstallation',
    ];

    // Identity, ownership, snapshots, type, revision and lifecycle
    // fields are assigned explicitly by the authorized service layer.
    // The generated daily_report_date column is never writable.
    protected $fillable = [
        'start_time',
        'end_time',
        'location',
        'site_checks',
        'weather',
        'system_information',
        'readings',
        'tests',
        'thermal_scan',
        'overall_outcome',
        'findings',
        'recommendations',
        'follow_up_actions',
        'follow_up_date',
        'sign_off',
    ];

    protected function casts(): array
    {
        return [
            'report_date' => 'date:Y-m-d',
            'daily_report_date' => 'date:Y-m-d',
            'follow_up_date' => 'date:Y-m-d',

            'sequence' => 'integer',
            'revision' => 'integer',

            'project_snapshot' => 'array',
            'crew_snapshot' => 'array',
            'site_checks' => 'array',
            'weather' => 'array',
            'system_information' => 'array',
            'readings' => 'array',
            'tests' => 'array',
            'thermal_scan' => 'array',
            'sign_off' => 'array',

            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'approved_at' => 'datetime',
            'returned_at' => 'datetime',
        ];
    }

    // ==========================================
    // PROJECT, DEPLOYMENT AND RESPONSIBLE USERS
    // ==========================================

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

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    // ==========================================
    // REPORT CONTENT AND HISTORY
    // ==========================================

    public function activities(): HasMany
    {
        return $this->hasMany(ServiceReportActivity::class)
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(ServiceReportAttachment::class)
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function photos(): HasMany
    {
        return $this->attachments()
            ->where('attachment_type', 'photo');
    }

    public function signatures(): HasMany
    {
        // The rendering/submission service must filter by the specific
        // revision. Historical signatures are intentionally retained.
        return $this->attachments()
            ->where('attachment_type', 'signature');
    }

    public function reviewLogs(): HasMany
    {
        return $this->hasMany(ServiceReportReviewLog::class)
            ->orderBy('occurred_at')
            ->orderBy('id');
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeDaily(Builder $query): Builder
    {
        return $query->where('report_type', self::TYPE_DAILY);
    }

    public function scopeCommissioning(Builder $query): Builder
    {
        return $query->where('report_type', self::TYPE_COMMISSIONING);
    }

    public function scopeAwaitingReview(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_SUBMITTED);
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_APPROVED);
    }

    public function scopeForProject(Builder $query, int $projectId): Builder
    {
        return $query->where('project_id', $projectId);
    }

    public function scopeForReportDate(Builder $query, string $date): Builder
    {
        return $query->where('report_date', $date);
    }

    // ==========================================
    // TYPE AND STATUS HELPERS
    // ==========================================

    public function isDaily(): bool
    {
        return $this->report_type === self::TYPE_DAILY;
    }

    public function isCommissioning(): bool
    {
        return $this->report_type === self::TYPE_COMMISSIONING;
    }

    public function isDraft(): bool
    {
        return $this->status === self::STATUS_DRAFT;
    }

    public function isSubmitted(): bool
    {
        return $this->status === self::STATUS_SUBMITTED;
    }

    public function isReturned(): bool
    {
        return $this->status === self::STATUS_RETURNED;
    }

    public function isApproved(): bool
    {
        return $this->status === self::STATUS_APPROVED;
    }

    public function isEditable(): bool
    {
        return $this->isDraft() || $this->isReturned();
    }

    public function isAwaitingReview(): bool
    {
        return $this->isSubmitted();
    }

    public function statusLabel(): string
    {
        return match ($this->status) {
            self::STATUS_DRAFT => 'Draft',
            self::STATUS_SUBMITTED => 'Submitted for review',
            self::STATUS_RETURNED => 'Returned for revision',
            self::STATUS_APPROVED => 'Approved',
            default => 'Unknown status',
        };
    }

    public function reportTitle(): string
    {
        return $this->isCommissioning()
            ? 'Commissioning Report'
            : 'Daily Service Report';
    }

    // ==========================================
    // JOB-TYPE AND FORM REQUIREMENTS
    // ==========================================

    public function recordedJobType(): ?string
    {
        $snapshot = $this->project_snapshot ?? [];
        $jobType = $snapshot['job_type'] ?? null;

        // Only use the live master for a new, as-yet-unsnapshotted draft.
        // Existing submitted or approved reports must not be reinterpreted
        // from a project whose job type was edited afterwards.
        if (! filled($jobType) && $this->isDraft()) {
            $jobType = $this->project?->job_type;
        }

        if ($jobType instanceof \BackedEnum) {
            $jobType = $jobType->value;
        }

        return is_string($jobType) && trim($jobType) !== ''
            ? trim($jobType)
            : null;
    }

    public function normalizedJobType(): ?string
    {
        $jobType = $this->recordedJobType();

        if ($jobType === null) {
            return null;
        }

        $jobType = strtolower($jobType);
        $jobType = preg_replace('/\s+/u', ' ', $jobType) ?? $jobType;
        $jobType = preg_replace('/\s*\/\s*/u', ' / ', $jobType) ?? $jobType;

        return trim($jobType);
    }

    public function isInstallationJob(): bool
    {
        return $this->normalizedJobType() === 'installation';
    }

    public function requiresActivities(): bool
    {
        return $this->isDaily();
    }

    public function allowsActivities(): bool
    {
        return $this->isDaily();
    }

    public function requiresTechnicalChecks(): bool
    {
        return $this->isCommissioning();
    }

    public function allowsTechnicalChecks(): bool
    {
        return $this->isCommissioning()
            || ($this->isDaily() && in_array(
                $this->normalizedJobType(),
                self::OPTIONAL_TECHNICAL_JOB_TYPES,
                true
            ));
    }

    public function isProgressEligibleJob(): bool
    {
        // This is only the type/job eligibility check.
        // The progress service must also find planned project activities.
        return $this->isDaily() && $this->isInstallationJob();
    }
}
