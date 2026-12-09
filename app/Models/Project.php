<?php

namespace App\Models;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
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
        return !$this->isCompleted()
            && !$this->isOnHold()
            && $this->current_stage ===
                ProjectStage::MaterialRequisition
            && $this->hasReadyBom();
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
    return !$this->isCompleted()
        && !$this->isOnHold()
        && $this->current_stage ===
            ProjectStage::DeploymentPreparation;
}

}