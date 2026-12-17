<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProjectDocument extends Model
{
    use HasFactory;

    public const REQUIRED_TYPES = [
        'site_survey_report' => 'Site Survey Report',
        'site_assessment_report' => 'Site Assessment Report',
        'detailed_design' => 'Approved Detailed Design',
        'bom' => 'Final Approved Bill of Materials (BOM)',
        'plans_drawings' => 'Approved Layout Plans',
        'single_line_diagram' => 'Single Line Diagram (SLD)',
        'technical_specifications' => 'Technical Specifications',
        'design_handover' => 'Design Handover Form / Checklist',
    ];

    public const CONDITIONAL_TYPES = [
        'design_correction' => 'Design Revision / Correction Form',
    ];

    public const LEGACY_TYPES = [
        'proposal' => 'Proposal',
    ];

    public const REVIEW_PENDING = 'pending';
    public const REVIEW_VERIFIED = 'verified';
    public const REVIEW_RETURNED = 'returned';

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

        // Review Management
        'review_status',
        'reviewed_by',
        'reviewed_at',
        'review_remarks',
    ];

    protected $hidden = [
        'file_path',
    ];

    protected $attributes = [
        'is_active' => true,
        'revision' => 1,
        'review_status' => self::REVIEW_PENDING,
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
            'is_active' => 'boolean',
            'revision' => 'integer',
            'superseded_at' => 'datetime',
            'archived_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    // ==========================================
    // DOCUMENT TYPES
    // ==========================================

    public static function documentTypes(): array
    {
        return array_merge(
            self::REQUIRED_TYPES,
            self::CONDITIONAL_TYPES,
            self::LEGACY_TYPES
        );
    }

    public static function uploadableTypes(): array
    {
        return array_keys(array_merge(
            self::REQUIRED_TYPES,
            self::CONDITIONAL_TYPES
        ));
    }

    public static function requiredTypes(): array
    {
        return array_keys(self::REQUIRED_TYPES);
    }

    public function getDocumentTypeLabelAttribute(): string
    {
        return self::documentTypes()[$this->document_type]
            ?? $this->document_type;
    }

    public function isRequired(): bool
    {
        return array_key_exists(
            $this->document_type,
            self::REQUIRED_TYPES
        );
    }

    public function isConditional(): bool
    {
        return array_key_exists(
            $this->document_type,
            self::CONDITIONAL_TYPES
        );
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

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'reviewed_by'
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

    public function scopeVerified(Builder $query): Builder
    {
        return $query->where(
            'review_status',
            self::REVIEW_VERIFIED
        );
    }

    public function scopePendingReview(Builder $query): Builder
    {
        return $query->where(
            'review_status',
            self::REVIEW_PENDING
        );
    }

    public function scopeReturned(Builder $query): Builder
    {
        return $query->where(
            'review_status',
            self::REVIEW_RETURNED
        );
    }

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
        return ! $this->is_active
            && $this->superseded_at !== null
            && $this->archived_at === null;
    }

    public function isArchived(): bool
    {
        return $this->archived_at !== null;
    }

    public function isVerified(): bool
    {
        return $this->isActive()
            && $this->review_status === self::REVIEW_VERIFIED;
    }

    public function isReturned(): bool
    {
        return $this->isActive()
            && $this->review_status === self::REVIEW_RETURNED;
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