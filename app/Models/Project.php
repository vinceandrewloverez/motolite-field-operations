<?php

namespace App\Models;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Project extends Model
{
    use HasFactory;

    protected $fillable = [
        // Project Information
        'classification',
        'client_name',
        'client_branch',
        'job_type',
        'site_type',
        'client_segment',
        'cluster',

        // Location
        'site_address',
        'street',
        'barangay',
        'city',
        'province',
        'region',
        'latitude',
        'longitude',

        // System Specifications
        'system_type',
        'pv_modules',
        'inverters',
        'batteries',
        'capacity',

        // Schedule
        'start_date',
        'target_date',
    ];

    protected function casts(): array
    {
        return [
            'status' => ProjectStatus::class,
            'current_stage' => ProjectStage::class,
            'status_before_hold' => ProjectStatus::class,

            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',

            'start_date' => 'date:Y-m-d',
            'target_date' => 'date:Y-m-d',
            'completed_at' => 'date:Y-m-d',

            'held_at' => 'datetime',
            'progress' => 'integer',
        ];
    }

    // ==========================================
    // PROJECT CREATOR
    // ==========================================

    public function creator(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'created_by'
        );
    }

    // ==========================================
    // PROJECT DOCUMENTS
    // ==========================================

    public function documents(): HasMany
    {
        return $this->hasMany(ProjectDocument::class);
    }

    public function activeDocuments(): HasMany
    {
        return $this->documents()->active();
    }

    // ==========================================
    // DESIGN DOCUMENT COMPLETENESS
    // ==========================================

    public function designDocumentChecklist(): array
    {
        $documents = $this->activeDocuments()
            ->with('bomItems')
            ->withCount('bomItems')
            ->get()
            ->groupBy('document_type');

        $checklist = [];

        foreach (
            ProjectDocument::documentTypes()
            as $type => $label
        ) {
            if (
                array_key_exists(
                    $type,
                    ProjectDocument::LEGACY_TYPES
                )
            ) {
                continue;
            }

            $files = $documents->get(
                $type,
                collect()
            );

            $required = array_key_exists(
                $type,
                ProjectDocument::REQUIRED_TYPES
            );

            $uploaded = $files->isNotEmpty();

            $available = $uploaded;

            if ($type === 'bom') {
                $available = $uploaded
                    && $files->every(
                        fn ($file) =>
                            $file->bom_items_count > 0
                    );
            }

            $returned = $files->contains(
                fn ($file) => $file->isReturned()
            );

            $verified = $available
                && $files->every(
                    fn ($file) => $file->isVerified()
                );

            $status = match (true) {
                $returned => 'returned',
                $verified => 'verified',
                $available => 'pending_review',
                $uploaded => 'incomplete',
                ! $required => 'conditional',
                default => 'missing',
            };

            $checklist[] = [
                'type' => $type,
                'label' => $label,
                'required' => $required,
                'uploaded' => $uploaded,
                'available' => $available,
                'verified' => $verified,
                'returned' => $returned,
                'status' => $status,
                'file_count' => $files->count(),
                'documents' => $files->values()->all(),
            ];
        }

        return $checklist;
    }

    public function designDocumentationSummary(): array
    {
        $checklist = collect(
            $this->designDocumentChecklist()
        );

        $required = $checklist->where(
            'required',
            true
        );

        $total = $required->count();

        $uploaded = $required
            ->where('uploaded', true)
            ->count();

        $available = $required
            ->where('available', true)
            ->count();

        $verified = $required
            ->where('verified', true)
            ->count();

        $returned = $checklist
            ->where('returned', true)
            ->count();

        $conditionalClear = $checklist
            ->where('required', false)
            ->every(
                fn ($item) =>
                    ! $item['uploaded']
                    || $item['verified']
            );

        return [
            'required_count' => $total,
            'uploaded_count' => $uploaded,
            'available_count' => $available,
            'verified_count' => $verified,
            'returned_count' => $returned,

            'missing_count' => $total - $uploaded,

            'completion_percentage' => $total > 0
                ? (int) round(($available / $total) * 100)
                : 0,

            'verification_percentage' => $total > 0
                ? (int) round(($verified / $total) * 100)
                : 0,

            'all_uploaded' => $total > 0
                && $uploaded === $total,

            'all_available' => $total > 0
                && $available === $total,

            'all_verified' => $total > 0
                && $verified === $total
                && $returned === 0
                && $conditionalClear,

            'checklist' => $checklist->values()->all(),
        ];
    }

    public function hasCompleteDesignDocuments(): bool
    {
        return $this
            ->designDocumentationSummary()['all_available'];
    }

    public function hasVerifiedDesignDocuments(): bool
    {
        return $this
            ->designDocumentationSummary()['all_verified'];
    }

    public function hasAcceptedDesignHandover(): bool
    {
        $latestDecision = $this->stageLogs()
            ->whereIn('action', [
                'design_handover_accepted',
                'design_handover_returned',
                'design_handover_invalidated',
            ])
            ->latest('id')
            ->first();

        return $latestDecision !== null
            && $latestDecision->action
                === 'design_handover_accepted';
    }

    public function canAcceptDesignHandover(): bool
    {
        return ! $this->isCompleted()
            && ! $this->isOnHold()
            && $this->hasVerifiedDesignDocuments();
    }

    // ==========================================
    // EXTRACTED BOM MATERIALS
    // ==========================================

    public function bomItems(): HasMany
    {
        return $this->hasMany(ProjectBomItem::class);
    }

    // ==========================================
    // PROJECT LIFECYCLE LOGS
    // ==========================================

    public function stageLogs(): HasMany
    {
        return $this->hasMany(ProjectStageLog::class);
    }

    // ==========================================
    // MATERIAL REQUISITIONS
    // ==========================================

    public function materialRequisitions(): HasMany
    {
        return $this->hasMany(
            MaterialRequisition::class
        );
    }

    public function activeRequisitions(): HasMany
    {
        return $this->materialRequisitions()
            ->whereNotIn('status', [
                'cancelled',
                'allocated',
            ]);
    }

    public function submittedRequisitions(): HasMany
    {
        return $this->materialRequisitions()
            ->whereNotNull('submitted_at')
            ->where('status', '!=', 'cancelled');
    }

    // ==========================================
    // BOM READINESS
    // ==========================================

    public function activeBomDocuments(): HasMany
    {
        return $this->documents()
            ->active()
            ->where('document_type', 'bom');
    }

    public function hasReadyBom(): bool
    {
        $documents = $this->activeBomDocuments()
            ->withCount('bomItems')
            ->get();

        return $documents->isNotEmpty()
            && $documents->every(
                fn ($document) =>
                    $document->bom_items_count > 0
            );
    }

    // ==========================================
    // MATERIAL REQUISITION ELIGIBILITY
    // ==========================================

public function canPrepareRequisition(): bool
{
    if ($this->isCompleted() || ! $this->hasReadyBom()) {
        return false;
    }

    // Preserve ongoing material transactions.
    if ($this->hasSubmittedRequisitions()) {
        return true;
    }

    // Require accepted and verified design documentation.
    return $this->hasAcceptedDesignHandover()
        && $this->hasVerifiedDesignDocuments();
}

    public function hasSubmittedRequisitions(): bool
    {
        return $this->submittedRequisitions()->exists();
    }

    // ==========================================
    // PROJECT STATUS HELPERS
    // ==========================================

    public function isOnHold(): bool
    {
        return $this->status === ProjectStatus::OnHold;
    }

    public function isCompleted(): bool
    {
        return $this->status === ProjectStatus::Completed;
    }

    // ==========================================
    // PROJECT DEPLOYMENTS
    // ==========================================

    public function deployments(): HasMany
    {
        return $this->hasMany(
            Deployment::class
        );
    }

    public function activeDeployments(): HasMany
    {
        return $this->deployments()
            ->whereNotIn('status', [
                'completed',
                'cancelled',
            ]);
    }

    // ==========================================
    // DEPLOYMENT PREPARATION ELIGIBILITY
    // ==========================================

    public function canPrepareDeployment(): bool
    {
        return ! $this->isCompleted();
    }
}