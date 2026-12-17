<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Material extends Model
{
    use HasFactory;

    protected $fillable = [
        'material_code',
        'description',
        'material_type',
        'material_group',
        'material_group_description',
        'unit',
        'is_active',
        'requires_review',
        'review_reason',
        'source',
        'imported_at',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'requires_review' => 'boolean',
            'imported_at' => 'datetime',
        ];
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }

    public function scopeInactive(Builder $query): Builder
    {
        return $query->where('is_active', false);
    }

    public function scopeRequiresReview(Builder $query): Builder
    {
        return $query->where('requires_review', true);
    }

    public function scopeVerified(Builder $query): Builder
    {
        return $query
            ->where('is_active', true)
            ->where('requires_review', false);
    }

    public function scopeSearch(
        Builder $query,
        string $search
    ): Builder {
        return $query->where(function (Builder $query) use ($search) {
            $query
                ->where('material_code', 'like', "%{$search}%")
                ->orWhere('description', 'like', "%{$search}%")
                ->orWhere('material_group', 'like', "%{$search}%")
                ->orWhere(
                    'material_group_description',
                    'like',
                    "%{$search}%"
                );
        });
    }

    // ==========================================
    // MATERIAL VALIDATION
    // ==========================================

    public function isUsable(): bool
    {
        return $this->is_active
            && ! $this->requires_review;
    }

    public function isVerified(): bool
    {
        return $this->isUsable();
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function inventory(): HasOne
    {
        return $this->hasOne(Inventory::class);
    }

    public function requisitionItems(): HasMany
    {
        return $this->hasMany(
            MaterialRequisitionItem::class,
            'material_id'
        );
    }

    // ==========================================
    // RECORD USAGE
    // ==========================================

    public function hasInventoryRecord(): bool
    {
        return $this->inventory()->exists();
    }

    public function hasRequisitionHistory(): bool
    {
        return $this->requisitionItems()->exists();
    }

    public function hasBomReferences(): bool
    {
        return ProjectBomItem::query()
            ->where('material_code', $this->material_code)
            ->exists();
    }

    // ==========================================
    // DELETION ELIGIBILITY
    // ==========================================

    public function canDelete(): bool
    {
        return ! $this->hasInventoryRecord()
            && ! $this->hasRequisitionHistory()
            && ! $this->hasBomReferences();
    }

    public function deletionBlockers(): array
    {
        $blockers = [];

        if ($this->hasInventoryRecord()) {
            $blockers[] =
                'Material has an existing inventory record.';
        }

        if ($this->hasRequisitionHistory()) {
            $blockers[] =
                'Material is associated with requisitions.';
        }

        if ($this->hasBomReferences()) {
            $blockers[] =
                'Material is referenced by a project BOM.';
        }

        return $blockers;
    }

    // ==========================================
    // MATERIAL STATUS
    // ==========================================

    public function getStatusLabelAttribute(): string
    {
        if (! $this->is_active) {
            return 'Inactive';
        }

        if ($this->requires_review) {
            return 'Requires Review';
        }

        return 'Active';
    }

    public function getCategoryAttribute(): string
    {
        $code = strtoupper(
            trim((string) $this->material_code)
        );

        return match (true) {
            str_starts_with($code, 'E') => 'E-CODE',
            str_starts_with($code, 'G') => 'G-CODE',
            default => 'Other',
        };
    }
}
