<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends Model
{
    use HasFactory;

    protected $fillable = [
        'movement_code',
        'inventory_id',

        // Requisition references
        'material_requisition_id',
        'material_requisition_item_id',

        // Transaction
        'movement_type',
        'quantity',

        // Stock balance snapshots
        'on_hand_before',
        'on_hand_after',
        'reserved_before',
        'reserved_after',

        // Transaction information
        'reference_number',
        'remarks',
        'performed_by',
        'performed_at',
    ];

    protected $appends = [
        'available_before',
        'available_after',
        'movement_label',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:4',

            'on_hand_before' => 'decimal:4',
            'on_hand_after' => 'decimal:4',

            'reserved_before' => 'decimal:4',
            'reserved_after' => 'decimal:4',

            'performed_at' => 'datetime',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function inventory(): BelongsTo
    {
        return $this->belongsTo(Inventory::class);
    }

    public function requisition(): BelongsTo
    {
        return $this->belongsTo(
            MaterialRequisition::class,
            'material_requisition_id'
        );
    }

    public function requisitionItem(): BelongsTo
    {
        return $this->belongsTo(
            MaterialRequisitionItem::class,
            'material_requisition_item_id'
        );
    }

    public function performer(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'performed_by'
        );
    }

    // ==========================================
    // COMPUTED AVAILABLE STOCK
    // ==========================================

    public function getAvailableBeforeAttribute(): string
    {
        return bcsub(
            $this->on_hand_before ?? '0',
            $this->reserved_before ?? '0',
            4
        );
    }

    public function getAvailableAfterAttribute(): string
    {
        return bcsub(
            $this->on_hand_after ?? '0',
            $this->reserved_after ?? '0',
            4
        );
    }

    // ==========================================
    // MOVEMENT LABEL
    // ==========================================

    public function getMovementLabelAttribute(): string
    {
        return match ($this->movement_type) {
            'stock_in' => 'Stock In',

            'stock_out' => 'Stock Out',

            'adjustment_in' => 'Adjustment In',

            'adjustment_out' => 'Adjustment Out',

            'reservation' => 'Material Reservation',

            'reservation_cancellation' =>
                'Reservation Cancellation',

            'material_release' => 'Material Release',

            'material_return' => 'Material Return',

            default => 'Unknown',
        };
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeIncoming(
        Builder $query
    ): Builder {
        return $query->whereIn('movement_type', [
            'stock_in',
            'adjustment_in',
            'material_return',
        ]);
    }

    public function scopeOutgoing(
        Builder $query
    ): Builder {
        return $query->whereIn('movement_type', [
            'stock_out',
            'adjustment_out',
            'material_release',
        ]);
    }

    public function scopeReservations(
        Builder $query
    ): Builder {
        return $query->whereIn('movement_type', [
            'reservation',
            'reservation_cancellation',
        ]);
    }

    public function scopeSearch(
        Builder $query,
        string $search
    ): Builder {
        return $query->where(
            function (Builder $query) use ($search) {
                $query
                    ->where(
                        'movement_code',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'reference_number',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhereHas(
                        'inventory.material',
                        fn (Builder $materialQuery) =>
                            $materialQuery->search($search)
                    )
                    ->orWhereHas(
                        'requisition',
                        fn (Builder $requisitionQuery) =>
                            $requisitionQuery->where(
                                'requisition_code',
                                'like',
                                "%{$search}%"
                            )
                    );
            }
        );
    }

    // ==========================================
    // MOVEMENT HELPERS
    // ==========================================

    public function increasesPhysicalStock(): bool
    {
        return bccomp(
            $this->on_hand_after,
            $this->on_hand_before,
            4
        ) > 0;
    }

    public function decreasesPhysicalStock(): bool
    {
        return bccomp(
            $this->on_hand_after,
            $this->on_hand_before,
            4
        ) < 0;
    }

    public function changesReservedStock(): bool
    {
        return bccomp(
            $this->reserved_after,
            $this->reserved_before,
            4
        ) !== 0;
    }
}