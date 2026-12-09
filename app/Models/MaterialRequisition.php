<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;


class MaterialRequisition extends Model
{
    use HasFactory;

    protected $fillable = [
        'requisition_code',
        'project_id',
        'requested_by',
        'required_date',
        'status',
        'remarks',
        'submitted_at',
        'reviewed_by',
        'reviewed_at',
        'warehouse_remarks',
        'allocated_at',
    ];

    protected function casts(): array
    {
        return [
            'required_date' => 'date:Y-m-d',
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'allocated_at' => 'datetime',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'requested_by'
        );
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'reviewed_by'
        );
    }

    public function items(): HasMany
    {
        return $this->hasMany(
            MaterialRequisitionItem::class
        );
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeDraft(Builder $query): Builder
    {
        return $query->where('status', 'draft');
    }

    public function scopeSubmitted(Builder $query): Builder
    {
        return $query->where('status', 'submitted');
    }

    public function scopePendingReview(
        Builder $query
    ): Builder {
        return $query->whereIn('status', [
            'submitted',
            'under_review',
        ]);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->whereNotIn('status', [
            'cancelled',
            'allocated',
        ]);
    }

    public function scopeAllocated(
        Builder $query
    ): Builder {
        return $query->where('status', 'allocated');
    }

    public function scopeWithShortages(
        Builder $query
    ): Builder {
        return $query->whereIn('status', [
            'partially_available',
            'unavailable',
        ]);
    }

    // ==========================================
    // STATUS HELPERS
    // ==========================================

    public function isDraft(): bool
    {
        return $this->status === 'draft';
    }

    public function isSubmitted(): bool
    {
        return $this->submitted_at !== null;
    }

    public function isAllocated(): bool
    {
        return $this->status === 'allocated';
    }

    public function isCancelled(): bool
    {
        return $this->status === 'cancelled';
    }

    public function isEditable(): bool
    {
        return $this->isDraft();
    }

    public function hasShortages(): bool
    {
        return in_array($this->status, [
            'partially_available',
            'unavailable',
        ], true);
    }

    public function statusLabel(): string
    {
        return match ($this->status) {
            'draft' => 'Draft',
            'submitted' => 'Submitted',
            'under_review' => 'Under Review',
            'partially_available' => 'Partially Available',
            'unavailable' => 'Unavailable',
            'available' => 'Available',
            'allocated' => 'Allocated',
            'cancelled' => 'Cancelled',
            default => 'Unknown',
        };
    }

        public function allocations(): HasMany
    {
        return $this->hasMany(
            MaterialAllocation::class,
            'material_requisition_item_id'
        );
    }

}