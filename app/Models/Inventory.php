<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Inventory extends Model
{
    use HasFactory;

    protected $fillable = [
        'material_id',

        // Stock quantities
        'on_hand_quantity',
        'reserved_quantity',
        'reorder_level',

        // Warehouse information
        'storage_location',
        'remarks',

        // Inventory tracking
        'last_stock_in_at',
        'last_stock_out_at',
        'last_counted_at',
        'updated_by',
    ];

    protected $appends = [
        'available_quantity',
        'stock_status',
    ];

    protected function casts(): array
    {
        return [
            'on_hand_quantity' => 'decimal:4',
            'reserved_quantity' => 'decimal:4',
            'reorder_level' => 'decimal:4',

            'last_stock_in_at' => 'datetime',
            'last_stock_out_at' => 'datetime',
            'last_counted_at' => 'datetime',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'updated_by'
        );
    }

    // ==========================================
    // COMPUTED AVAILABLE QUANTITY
    // ==========================================

    public function getAvailableQuantityAttribute(): string
    {
        return bcsub(
            $this->on_hand_quantity ?? '0',
            $this->reserved_quantity ?? '0',
            4
        );
    }

    // ==========================================
    // COMPUTED STOCK STATUS
    // ==========================================

    public function getStockStatusAttribute(): string
    {
        if (
            bccomp(
                $this->on_hand_quantity ?? '0',
                '0',
                4
            ) <= 0
        ) {
            return 'out_of_stock';
        }

        if (
            bccomp(
                $this->available_quantity,
                '0',
                4
            ) <= 0
        ) {
            return 'fully_reserved';
        }

        if (
            $this->reorder_level !== null &&
            bccomp(
                $this->available_quantity,
                $this->reorder_level,
                4
            ) <= 0
        ) {
            return 'low_stock';
        }

        return 'in_stock';
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeInStock(
        Builder $query
    ): Builder {
        return $query->whereRaw(
            'on_hand_quantity > reserved_quantity'
        );
    }

    public function scopeOutOfStock(
        Builder $query
    ): Builder {
        return $query->where(
            'on_hand_quantity',
            '<=',
            0
        );
    }

    public function scopeFullyReserved(
        Builder $query
    ): Builder {
        return $query
            ->where('on_hand_quantity', '>', 0)
            ->whereColumn(
                'reserved_quantity',
                '>=',
                'on_hand_quantity'
            );
    }

    public function scopeLowStock(
        Builder $query
    ): Builder {
        return $query
            ->whereNotNull('reorder_level')
            ->whereRaw(
                'on_hand_quantity > reserved_quantity'
            )
            ->whereRaw(
                '(on_hand_quantity - reserved_quantity)
                <= reorder_level'
            );
    }

    public function scopeSearch(
        Builder $query,
        string $search
    ): Builder {
        return $query->where(
            function (Builder $query) use ($search) {
                $query
                    ->where(
                        'storage_location',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhereHas(
                        'material',
                        fn (Builder $materialQuery) => $materialQuery->search($search)
                    );
            }
        );
    }

    // ==========================================
    // STOCK AVAILABILITY HELPERS
    // ==========================================

    public function hasAvailableStock(): bool
    {
        return bccomp(
            $this->available_quantity,
            '0',
            4
        ) > 0;
    }

    public function canAllocate(string $quantity): bool
    {
        if (! preg_match(
            '/^\d{1,11}(?:\.\d{1,4})?$/',
            $quantity
        )) {
            return false;
        }

        return bccomp($quantity, '0', 4) > 0
            && bccomp(
                $this->available_quantity,
                $quantity,
                4
            ) >= 0
            && ($this->material?->isUsable() ?? false);
    }

    public function shortageQuantity(
        string $requested
    ): string {
        if (! preg_match(
            '/^\d{1,11}(?:\.\d{1,4})?$/',
            $requested
        )) {
            throw new \InvalidArgumentException(
                'Invalid requested quantity.'
            );
        }

        if (
            bccomp(
                $requested,
                $this->available_quantity,
                4
            ) <= 0
        ) {
            return '0.0000';
        }

        return bcsub(
            $requested,
            $this->available_quantity,
            4
        );
    }

    // ==========================================
    // STOCK STATUS LABEL
    // ==========================================

    public function stockStatusLabel(): string
    {
        return match ($this->stock_status) {
            'in_stock' => 'In Stock',
            'low_stock' => 'Low Stock',
            'fully_reserved' => 'Fully Reserved',
            'out_of_stock' => 'Out of Stock',
            default => 'Unknown',
        };
    }

    // ==========================================
    // STOCK MOVEMENT HISTORY
    // ==========================================

    public function stockMovements(): HasMany
    {
        return $this->hasMany(
            StockMovement::class
        );
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(
            MaterialAllocation::class
        );
    }
}
