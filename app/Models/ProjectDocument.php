<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Builder;

class ProjectDocument extends Model
{
    use HasFactory;

    protected $fillable = [
        'project_id',
        'document_type',
        'title',
        'original_name',
        'file_path',
        'mime_type',
        'file_size',
        'remarks',

        // Revision Management
        'is_active',
        'revision',
        'replaces_document_id',
        'superseded_at',

        // Archive Management
        'archived_at',
        'archived_by',
        'archive_reason',
    ];

    protected $hidden = [
        'file_path',
    ];

    protected $attributes = [
        'is_active' => true,
        'revision' => 1,
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
            'is_active' => 'boolean',
            'revision' => 'integer',
            'superseded_at' => 'datetime',
            'archived_at' => 'datetime',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'uploaded_by'
        );
    }

    public function bomItems(): HasMany
    {
        return $this->hasMany(
            ProjectBomItem::class,
            'project_document_id'
        );
    }

    public function previousRevision(): BelongsTo
    {
        return $this->belongsTo(
            self::class,
            'replaces_document_id'
        );
    }

    public function subsequentRevisions(): HasMany
    {
        return $this->hasMany(
            self::class,
            'replaces_document_id'
        );
    }

    public function archivedBy(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'archived_by'
        );
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopeActive(Builder $query): Builder
    {
        return $query
            ->where('is_active', true)
            ->whereNull('archived_at')
            ->whereNull('superseded_at');
    }

    public function scopeSuperseded(Builder $query): Builder
    {
        return $query
            ->where('is_active', false)
            ->whereNotNull('superseded_at')
            ->whereNull('archived_at');
    }

    public function scopeArchived(Builder $query): Builder
    {
        return $query->whereNotNull('archived_at');
    }

    // Retrieve active BOMs with saved material items
    public function scopeReadyForRequisition(
        Builder $query
    ): Builder {
        return $query
            ->active()
            ->where('document_type', 'bom')
            ->whereHas('bomItems');
    }

    // ==========================================
    // DOCUMENT STATUS
    // ==========================================

    public function isActive(): bool
    {
        return $this->is_active
            && $this->archived_at === null
            && $this->superseded_at === null;
    }

    public function isSuperseded(): bool
    {
        return !$this->is_active
            && $this->superseded_at !== null
            && $this->archived_at === null;
    }

    public function isArchived(): bool
    {
        return $this->archived_at !== null;
    }

    public function isReadyForRequisition(): bool
    {
        return $this->document_type === 'bom'
            && $this->isActive()
            && $this->bomItems()->exists();
    }

    public function getDocumentStatusAttribute(): string
    {
        if ($this->isArchived()) {
            return 'archived';
        }

        if ($this->isSuperseded()) {
            return 'superseded';
        }

        if ($this->isActive()) {
            return 'active';
        }

        return 'inactive';
    }
}