<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProjectBomItem extends Model
{
    use HasFactory;

    protected $fillable = [
        'project_id',
        'project_document_id',
        'material_code',
        'description',
        'quantity',
        'unit',
        'source_row',
        'is_manual_pr',
        'is_verified',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:4',
            'source_row' => 'integer',
            'is_manual_pr' => 'boolean',
            'is_verified' => 'boolean',
        ];
    }

    // ==========================================
    // ASSOCIATED PROJECT
    // ==========================================

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    // ==========================================
    // ORIGINAL BOM DOCUMENT
    // ==========================================

    public function document(): BelongsTo
    {
        return $this->belongsTo(
            ProjectDocument::class,
            'project_document_id'
        );
    }

    // ==========================================
    // GEMI MATERIAL MASTER
    // ==========================================

    public function material(): BelongsTo
    {
        return $this->belongsTo(
            Material::class,
            'material_code',
            'material_code'
        );
    }

    // ==========================================
    // MATERIAL REQUISITION ITEMS
    // ==========================================

    public function requisitionItems(): HasMany
    {
        return $this->hasMany(
            MaterialRequisitionItem::class,
            'project_bom_item_id'
        );
    }

    public function submittedRequisitionItems(): HasMany
    {
        return $this->requisitionItems()
            ->whereHas('requisition', function (Builder $query) {
                $query
                    ->whereNotNull('submitted_at')
                    ->where('status', '!=', 'cancelled');
            });
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeActive(Builder $query): Builder
    {
        return $query->whereHas(
            'document',
            fn (Builder $query) => $query->active()
        );
    }

    public function scopeVerified(Builder $query): Builder
    {
        return $query->where('is_verified', true);
    }

    public function scopeUnverified(Builder $query): Builder
    {
        return $query->where('is_verified', false);
    }

    public function scopeManualPr(Builder $query): Builder
    {
        return $query->where('is_manual_pr', true);
    }

    public function scopeRequiresReview(
        Builder $query
    ): Builder {
        return $query
            ->where('is_verified', false)
            ->where('is_manual_pr', false);
    }

    // ==========================================
    // MATERIAL VALIDATION HELPERS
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

    public function hasMaterialMaster(): bool
    {
        return $this->material()->exists();
    }

    public function isActiveBomItem(): bool
    {
        return $this->document?->isActive() ?? false;
    }

    // ==========================================
    // MATERIAL CATEGORY
    // ==========================================

    public function materialCategory(): string
    {
        $code = strtoupper(
            trim($this->material_code ?? '')
        );

        return match (true) {
            $this->is_manual_pr,
            $code === 'MANUAL PR' => 'manual_pr',

            $code === '' => 'missing_code',

            str_starts_with($code, 'E') => 'e_code',

            str_starts_with($code, 'G') => 'g_code',

            default => 'other',
        };
    }

    // ==========================================
    // REQUISITION QUANTITY TRACKING
    // ==========================================

    public function requestedQuantity(): float
    {
        return round(
            (float) $this->submittedRequisitionItems()
                ->sum('requested_quantity'),
            4
        );
    }

    public function allocatedQuantity(): float
    {
        return round(
            (float) $this->submittedRequisitionItems()
                ->sum('allocated_quantity'),
            4
        );
    }

    public function remainingRequestableQuantity(): float
    {
        return round(
            max(
                0,
                (float) $this->quantity
                    - $this->requestedQuantity()
            ),
            4
        );
    }

    public function isFullyRequested(): bool
    {
        return $this->remainingRequestableQuantity() <= 0;
    }

    // ==========================================
    // REQUISITION HISTORY PROTECTION
    // ==========================================

    public function hasSubmittedRequisitions(): bool
    {
        return $this->submittedRequisitionItems()
            ->exists();
    }
}
