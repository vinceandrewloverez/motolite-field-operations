<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

class ServiceReportReviewLog extends Model
{
    use HasFactory;

    public const ACTION_CREATED = 'created';
    public const ACTION_SUBMITTED = 'submitted';
    public const ACTION_RETURNED = 'returned';
    public const ACTION_RESUBMITTED = 'resubmitted';
    public const ACTION_APPROVED = 'approved';

    public const ACTIONS = [
        self::ACTION_CREATED,
        self::ACTION_SUBMITTED,
        self::ACTION_RETURNED,
        self::ACTION_RESUBMITTED,
        self::ACTION_APPROVED,
    ];

    // These fields are populated by the authorized workflow service.
    // No request payload will be mass-assigned directly into the log.
    protected $fillable = [
        'performed_by',
        'revision',
        'action',
        'from_status',
        'to_status',
        'remarks',
        'snapshot',
        'occurred_at',
    ];

    protected function casts(): array
    {
        return [
            'revision' => 'integer',
            'snapshot' => 'array',
            'occurred_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Review history is append-only through this Eloquent model.
        // The workflow service must also avoid bulk updates/deletes,
        // which bypass individual model events.
        static::updating(function (): void {
            throw new LogicException('Existing service report review logs cannot be modified.');
        });

        static::deleting(function (): void {
            throw new LogicException('Existing service report review logs cannot be deleted.');
        });
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function serviceReport(): BelongsTo
    {
        return $this->belongsTo(ServiceReport::class);
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by');
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeForRevision(Builder $query, int $revision): Builder
    {
        return $query->where('revision', $revision);
    }

    public function scopeSubmissions(Builder $query): Builder
    {
        return $query->whereIn('action', [
            self::ACTION_SUBMITTED,
            self::ACTION_RESUBMITTED,
        ]);
    }

    // ==========================================
    // HISTORY HELPERS
    // ==========================================

    public function isSubmission(): bool
    {
        return in_array($this->action, [
            self::ACTION_SUBMITTED,
            self::ACTION_RESUBMITTED,
        ], true);
    }

    public function isReturn(): bool
    {
        return $this->action === self::ACTION_RETURNED;
    }

    public function isApproval(): bool
    {
        return $this->action === self::ACTION_APPROVED;
    }

    public function hasSnapshot(): bool
    {
        return is_array($this->snapshot) && $this->snapshot !== [];
    }

    public function actionLabel(): string
    {
        return match ($this->action) {
            self::ACTION_CREATED => 'Draft created',
            self::ACTION_SUBMITTED => 'Submitted',
            self::ACTION_RETURNED => 'Returned for revision',
            self::ACTION_RESUBMITTED => 'Resubmitted',
            self::ACTION_APPROVED => 'Approved',
            default => 'Unknown action',
        };
    }
}
