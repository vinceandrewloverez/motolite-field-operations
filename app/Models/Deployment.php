<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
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
        'working_dates',
        'call_time',
        'assembly_point',
        'vehicle_type',
        'vehicle_plate_number',
        'driver_name',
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
            'working_dates' => 'array',

            'tools_ready' => 'boolean',
            'transport_ready' => 'boolean',
            'site_access_confirmed' => 'boolean',

            'confirmed_at' => 'datetime',
            'deployed_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    // ==========================================
    // PROJECT
    // ==========================================

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    // ==========================================
    // ASSIGNED FOREMAN
    // ==========================================

    public function foreman(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'foreman_id'
        );
    }

    // ==========================================
    // PROJECT PLANNER
    // ==========================================

    public function preparer(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'prepared_by'
        );
    }

    // ==========================================
    // WORKER ASSIGNMENTS
    // ==========================================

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

    // ==========================================
    // STATUS HELPERS
    // ==========================================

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

    // ==========================================
    // WORKING DATE HELPERS
    // ==========================================

    public function scheduledWorkingDates(): array
    {
        $dates = array_values(
            array_unique(
                array_filter(
                    $this->working_dates ?? [],
                    fn ($date) => is_string($date)
                )
            )
        );

        sort($dates);

        return $dates;
    }

    public function hasConfiguredWorkingDates(): bool
    {
        return $this->working_dates !== null
            && count($this->scheduledWorkingDates()) > 0;
    }

    public function workingDayCount(): int
    {
        return count(
            $this->scheduledWorkingDates()
        );
    }

    public function isWorkingDate(string $date): bool
    {
        return in_array(
            $date,
            $this->scheduledWorkingDates(),
            true
        );
    }

    public function hasValidWorkingDates(): bool
    {
        if (
            ! $this->deployment_date ||
            ! $this->target_completion_date ||
            ! $this->hasConfiguredWorkingDates()
        ) {
            return false;
        }

        $start = $this->deployment_date->format('Y-m-d');
        $end = $this->target_completion_date->format('Y-m-d');

        foreach ($this->scheduledWorkingDates() as $date) {
            if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
                return false;
            }

            [$year, $month, $day] = array_map(
                'intval',
                explode('-', $date)
            );

            if (! checkdate($month, $day, $year)) {
                return false;
            }

            if ($date < $start || $date > $end) {
                return false;
            }
        }

        return true;
    }

    public function hasConfirmedWorkingSchedule(): bool
    {
        return $this->confirmed_at !== null
            && in_array(
                $this->status,
                ['ready', 'deployed', 'completed'],
                true
            )
            && $this->hasValidWorkingDates();
    }

    public function requiresToolboxTalk(string $date): bool
    {
        return $this->hasConfirmedWorkingSchedule()
            && $this->isWorkingDate($date);
    }

    // ==========================================
    // TRANSPORTATION
    // ==========================================

    public function hasCompleteTransportDetails(): bool
    {
        if (! $this->transport_ready) {
            return false;
        }

        if (! filled($this->vehicle_type)) {
            return false;
        }

        if ($this->vehicle_type === 'not_required') {
            return true;
        }

        return filled($this->vehicle_plate_number)
            && filled($this->driver_name);
    }

    // ==========================================
    // PREPARATION READINESS
    // ==========================================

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
            && ! $this->workers()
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

    // ==========================================
    // EXTENDED DEPLOYMENT READINESS
    // ==========================================

    public function isOperationallyReady(): bool
    {
        return $this->isPreparationComplete()
            && $this->hasValidWorkingDates()
            && $this->hasCompleteTransportDetails();
    }
}
