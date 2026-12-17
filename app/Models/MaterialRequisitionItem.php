<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MaterialRequisitionItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'material_requisition_id',
        'project_bom_item_id',
        'material_id',

        // Material snapshot
        'material_code',
        'description',
        'unit',

        // Quantities
        'bom_quantity',
        'requested_quantity',
        'available_quantity',
        'allocated_quantity',

        // Material validation
        'is_manual_pr',
        'is_verified',
        'validation_status',

        // Warehouse availability
        'availability_status',
        'remarks',
        'warehouse_remarks',
    ];

    protected function casts(): array
    {
        return [
            'bom_quantity' => 'decimal:4',
            'requested_quantity' => 'decimal:4',
            'available_quantity' => 'decimal:4',
            'allocated_quantity' => 'decimal:4',

            'is_manual_pr' => 'boolean',
            'is_verified' => 'boolean',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function requisition(): BelongsTo
    {
        return $this->belongsTo(
            MaterialRequisition::class,
            'material_requisition_id'
        );
    }

    public function bomItem(): BelongsTo
    {
        return $this->belongsTo(
            ProjectBomItem::class,
            'project_bom_item_id'
        );
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(
            Material::class
        );
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeVerified(
        Builder $query
    ): Builder {
        return $query->where('is_verified', true);
    }

    public function scopeUnverified(
        Builder $query
    ): Builder {
        return $query->where('is_verified', false);
    }

    public function scopeManualPr(
        Builder $query
    ): Builder {
        return $query->where('is_manual_pr', true);
    }

    public function scopePending(
        Builder $query
    ): Builder {
        return $query->where(
            'availability_status',
            'pending'
        );
    }

    public function scopeAvailable(
        Builder $query
    ): Builder {
        return $query->where(
            'availability_status',
            'available'
        );
    }

    public function scopeWithShortages(
        Builder $query
    ): Builder {
        return $query->whereIn(
            'availability_status',
            [
                'partially_available',
                'unavailable',
            ]
        );
    }

    // ==========================================
    // VALIDATION HELPERS
    // ==========================================

    public function isManualProcurement(): bool
    {
        return $this->is_manual_pr;
    }

    public function isMaterialVerified(): bool
    {
        return $this->is_verified;
    }

    public function requiresMaterialReview(): bool
    {
        return ! $this->is_verified
            && ! $this->is_manual_pr;
    }

    public function isAvailabilityChecked(): bool
    {
        return $this->available_quantity !== null
            && in_array(
                $this->availability_status,
                [
                    'available',
                    'partially_available',
                    'unavailable',
                ],
                true
            );
    }

    public function isFullyAvailable(): bool
    {
        return $this->isAvailabilityChecked()
            && (float) $this->available_quantity
                >= (float) $this->requested_quantity;
    }

    public function isFullyAllocated(): bool
    {
        return (float) $this->requested_quantity > 0
            && (float) $this->allocated_quantity
                >= (float) $this->requested_quantity;
    }

    // ==========================================
    // QUANTITY HELPERS
    // ==========================================

    public function remainingQuantity(): float
    {
        return round(max(
            0,
            (float) $this->requested_quantity
                - (float) $this->allocated_quantity
        ), 4);
    }

    public function shortageQuantity(): ?float
    {
        if (! $this->isAvailabilityChecked()) {
            return null;
        }

        return round(max(
            0,
            (float) $this->requested_quantity
                - (float) $this->available_quantity
        ), 4);
    }

    // ==========================================
    // STATUS LABELS
    // ==========================================

    public function availabilityLabel(): string
    {
        return match ($this->availability_status) {
            'pending' => 'Pending Availability Check',
            'available' => 'Available',
            'partially_available' => 'Partially Available',
            'unavailable' => 'Unavailable',
            'manual_procurement' => 'Manual Procurement',
            default => 'Unknown',
        };
    }

    public function validationLabel(): string
    {
        return match ($this->validation_status) {
            'verified' => 'Verified',
            'manual_pr' => 'Manual PR',
            'pending_master' => 'Pending Master List',
            'description_mismatch' => 'Description Review',
            'unit_mismatch' => 'Unit Review',
            'unknown_code' => 'Unknown Material Code',
            'missing_code' => 'Missing Material Code',
            'inactive' => 'Inactive Material',
            'needs_review' => 'Needs Review',
            'invalid_data' => 'Invalid Data',
            default => 'Not Checked',
        };
    }

    // ==========================================
    // MATERIAL ALLOCATIONS
    // ==========================================

    public function allocations(): HasMany
    {
        return $this->hasMany(
            MaterialAllocation::class,
            'material_requisition_item_id'
        );
    }
}
