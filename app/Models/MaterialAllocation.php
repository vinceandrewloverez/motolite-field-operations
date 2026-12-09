<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MaterialAllocation extends Model
{
    use HasFactory;

    protected $fillable = [
        'allocation_code',

        // References
        'material_requisition_item_id',
        'inventory_id',

        // Quantities
        'allocated_quantity',
        'released_quantity',
        'cancelled_quantity',

        // Status
        'status',

        // Allocation tracking
        'allocated_by',
        'allocated_at',

        // Release tracking
        'released_by',
        'released_at',

        // Cancellation tracking
        'cancelled_by',
        'cancelled_at',
        'cancellation_reason',

        // Additional information
        'remarks',
    ];

    protected $appends = [
        'remaining_quantity',
        'status_label',
    ];

    protected function casts(): array
    {
        return [
            'allocated_quantity' => 'decimal:4',
            'released_quantity' => 'decimal:4',
            'cancelled_quantity' => 'decimal:4',

            'allocated_at' => 'datetime',
            'released_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function requisitionItem(): BelongsTo
    {
        return $this->belongsTo(
            MaterialRequisitionItem::class,
            'material_requisition_item_id'
        );
    }

    public function inventory(): BelongsTo
    {
        return $this->belongsTo(
            Inventory::class
        );
    }

    public function allocator(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'allocated_by'
        );
    }

    public function releaser(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'released_by'
        );
    }

    public function canceller(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'cancelled_by'
        );
    }

    // ==========================================
    // COMPUTED REMAINING QUANTITY
    // ==========================================

    public function getRemainingQuantityAttribute(): string
    {
        return bcsub(
            bcsub(
                $this->allocated_quantity ?? '0',
                $this->released_quantity ?? '0',
                4
            ),
            $this->cancelled_quantity ?? '0',
            4
        );
    }

    // ==========================================
    // STATUS LABEL
    // ==========================================

    public function getStatusLabelAttribute(): string
    {
        return match ($this->status) {
            'reserved' => 'Reserved',

            'partially_released' =>
                'Partially Released',

            'released' => 'Released',

            'cancelled' => 'Cancelled',

            'closed' => 'Closed',

            default => 'Unknown',
        };
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeActive(
        Builder $query
    ): Builder {
        return $query
            ->whereIn('status', [
                'reserved',
                'partially_released',
            ])
            ->whereRaw(
                'allocated_quantity >
                (released_quantity + cancelled_quantity)'
            );
    }

    public function scopeReserved(
        Builder $query
    ): Builder {
        return $query->where(
            'status',
            'reserved'
        );
    }

    public function scopePartiallyReleased(
        Builder $query
    ): Builder {
        return $query->where(
            'status',
            'partially_released'
        );
    }

    public function scopeReleased(
        Builder $query
    ): Builder {
        return $query->where(
            'status',
            'released'
        );
    }

    public function scopeCancelled(
        Builder $query
    ): Builder {
        return $query->where(
            'status',
            'cancelled'
        );
    }

    public function scopeClosed(
        Builder $query
    ): Builder {
        return $query->whereIn('status', [
            'released',
            'cancelled',
            'closed',
        ]);
    }

    // ==========================================
    // ALLOCATION STATUS HELPERS
    // ==========================================

    public function isActive(): bool
    {
        return in_array(
            $this->status,
            [
                'reserved',
                'partially_released',
            ],
            true
        )
        && bccomp(
            $this->remaining_quantity,
            '0',
            4
        ) > 0;
    }

    public function isFullyReleased(): bool
    {
        return bccomp(
            $this->allocated_quantity ?? '0',
            '0',
            4
        ) > 0
        && bccomp(
            $this->released_quantity ?? '0',
            $this->allocated_quantity ?? '0',
            4
        ) === 0;
    }

    public function isFullyCancelled(): bool
    {
        return bccomp(
            $this->allocated_quantity ?? '0',
            '0',
            4
        ) > 0
        && bccomp(
            $this->cancelled_quantity ?? '0',
            $this->allocated_quantity ?? '0',
            4
        ) === 0;
    }

    public function isClosed(): bool
    {
        return in_array(
            $this->status,
            [
                'released',
                'cancelled',
                'closed',
            ],
            true
        );
    }

    // ==========================================
    // RELEASE ELIGIBILITY
    // ==========================================

    public function canRelease(
        string $quantity
    ): bool {
        $quantity = trim($quantity);

        if (!preg_match(
            '/^\d{1,11}(?:\.\d{1,4})?$/',
            $quantity
        )) {
            return false;
        }

        return $this->isActive()
            && bccomp(
                $quantity,
                '0',
                4
            ) > 0
            && bccomp(
                $quantity,
                $this->remaining_quantity,
                4
            ) <= 0;
    }

    // ==========================================
    // CANCELLATION ELIGIBILITY
    // ==========================================

    public function canCancel(
        string $quantity
    ): bool {
        return $this->canRelease($quantity);
    }

    // ==========================================
    // DETERMINE ALLOCATION STATUS
    // ==========================================

    public function determineStatus(): string
    {
        if ($this->isFullyReleased()) {
            return 'released';
        }

        if ($this->isFullyCancelled()) {
            return 'cancelled';
        }

        if (
            bccomp(
                $this->remaining_quantity,
                '0',
                4
            ) === 0
        ) {
            return 'closed';
        }

        if (
            bccomp(
                $this->released_quantity ?? '0',
                '0',
                4
            ) > 0
        ) {
            return 'partially_released';
        }

        return 'reserved';
    }
}