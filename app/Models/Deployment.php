<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Deployment extends Model
{
    use HasFactory;

    protected $fillable = [
        'deployment_code',
        'project_id',
        'foreman_id',
        'prepared_by',
        'deployment_date',
        'target_completion_date',
        'call_time',
        'assembly_point',
        'tools_ready',
        'transport_ready',
        'site_access_confirmed',
        'instructions',
    ];

    protected function casts(): array
    {
        return [
            'deployment_date' => 'date:Y-m-d',
            'target_completion_date' => 'date:Y-m-d',

            'tools_ready' => 'boolean',
            'transport_ready' => 'boolean',
            'site_access_confirmed' => 'boolean',

            'confirmed_at' => 'datetime',
            'deployed_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    // PROJECT

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    // ASSIGNED FOREMAN

    public function foreman(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'foreman_id'
        );
    }

    // PROJECT PLANNER

    public function preparer(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'prepared_by'
        );
    }

    // WORKER ASSIGNMENTS

    public function assignments(): HasMany
    {
        return $this->hasMany(
            DeploymentWorker::class
        );
    }

    public function workers(): BelongsToMany
    {
        return $this->belongsToMany(
            Worker::class,
            'deployment_workers'
        )
            ->withPivot([
                'id',
                'assigned_by',
                'assigned_at',
            ])
            ->withTimestamps();
    }

    // STATUS HELPERS

    public function isDraft(): bool
    {
        return $this->status === 'draft';
    }

    public function isReady(): bool
    {
        return $this->status === 'ready';
    }

    public function isDeployed(): bool
    {
        return $this->status === 'deployed';
    }

    public function isCompleted(): bool
    {
        return $this->status === 'completed';
    }

    public function isCancelled(): bool
    {
        return $this->status === 'cancelled';
    }

    // PREPARATION READINESS

    public function hasCompleteSchedule(): bool
    {
        return $this->deployment_date !== null
            && $this->target_completion_date !== null
            && $this->call_time !== null
            && filled($this->assembly_point)
            && $this->target_completion_date
                ->greaterThanOrEqualTo(
                    $this->deployment_date
                );
    }

    public function hasAssignedPersonnel(): bool
    {
        return $this->foreman_id !== null
            && $this->foreman()
                ->where('role', 'foreman')
                ->exists()
            && $this->workers()->exists()
            && !$this->workers()
                ->where('workers.is_active', false)
                ->exists();
    }

    public function hasCompleteRequirements(): bool
    {
        return $this->tools_ready
            && $this->transport_ready
            && $this->site_access_confirmed;
    }

    public function isPreparationComplete(): bool
    {
        return $this->hasCompleteSchedule()
            && $this->hasAssignedPersonnel()
            && $this->hasCompleteRequirements();
    }
}