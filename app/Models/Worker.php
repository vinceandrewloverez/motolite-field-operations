<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Worker extends Model
{
    use HasFactory;

    // ==========================================
    // WORKER POSITIONS
    // ==========================================

    public const POSITIONS = [
        'Foreman',
        'Leadman',
        'Electrician',
        'Installer',
        'Technician',
        'Helper',
        'Driver',
        'Safety Officer',
        'Other',
    ];

    public const EMERGENCY_RELATIONSHIPS = [
        'Spouse',
        'Parent',
        'Sibling',
        'Child',
        'Relative',
        'Friend',
        'Other',
    ];

    // ==========================================
    // MASS ASSIGNMENT
    // ==========================================

    protected $fillable = [
        'worker_code',

        // Personal information
        'first_name',
        'middle_name',
        'last_name',
        'contact_number',

        // Employment information
        'position',
        'company',
        'mobile_number',

        // ID photograph
        'photo_path',

        // Emergency contact
        'emergency_first_name',
        'emergency_middle_name',
        'emergency_last_name',
        'emergency_contact_number',
        'emergency_relationship',

        // Worker status
        'is_active',
    ];

    protected $hidden = [
        'qr_token',

        // Protect emergency contact information
        'emergency_first_name',
        'emergency_middle_name',
        'emergency_last_name',
        'emergency_contact_number',
        'emergency_relationship',
    ];

    protected $appends = [
        'full_name',
        'photo_url',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    // ==========================================
    // AUTOMATIC QR IDENTIFIER
    // ==========================================

    protected static function booted(): void
    {
        static::creating(function (Worker $worker) {
            if (! $worker->qr_token) {
                $worker->qr_token =
                    (string) Str::uuid();
            }
        });
    }

    // ==========================================
    // WORKER FULL NAME
    // ==========================================

    public function getFullNameAttribute(): string
    {
        return collect([
            $this->first_name,
            $this->middle_name,
            $this->last_name,
        ])
            ->filter()
            ->implode(' ');
    }

    // ==========================================
    // EMERGENCY CONTACT FULL NAME
    // ==========================================

    public function getEmergencyFullNameAttribute(): string
    {
        return collect([
            $this->emergency_first_name,
            $this->emergency_middle_name,
            $this->emergency_last_name,
        ])
            ->filter()
            ->implode(' ');
    }

    // ==========================================
    // WORKER PHOTO
    // ==========================================

    public function getPhotoUrlAttribute(): ?string
    {
        if (! $this->photo_path) {
            return null;
        }

        return asset(
            'storage/'.$this->photo_path
        );
    }

    // ==========================================
    // DEPLOYMENT ASSIGNMENTS
    // ==========================================

    public function assignments(): HasMany
    {
        return $this->hasMany(
            DeploymentWorker::class
        );
    }

    public function deployments(): BelongsToMany
    {
        return $this->belongsToMany(
            Deployment::class,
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
    // ACTIVE WORKERS
    // ==========================================

    public function scopeActive(
        Builder $query
    ): Builder {
        return $query->where(
            'is_active',
            true
        );
    }

    // ==========================================
    // INACTIVE WORKERS
    // ==========================================

    public function scopeInactive(
        Builder $query
    ): Builder {
        return $query->where(
            'is_active',
            false
        );
    }

    // ==========================================
    // WORKER SEARCH
    // ==========================================

    public function scopeSearch(
        Builder $query,
        string $search
    ): Builder {
        return $query->where(
            function (Builder $query) use ($search) {
                $query
                    ->where(
                        'worker_code',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'first_name',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'middle_name',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'last_name',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'position',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'company',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhereRaw(
                        "CONCAT_WS(' ', first_name, middle_name, last_name) LIKE ?",
                        ["%{$search}%"]
                    );
            }
        );
    }

    // ==========================================
    // POSITION FILTER
    // ==========================================

    public function scopePosition(
        Builder $query,
        string $position
    ): Builder {
        return $query->where(
            'position',
            $position
        );
    }

    // ==========================================
    // COMPANY FILTER
    // ==========================================

    public function scopeCompany(
        Builder $query,
        string $company
    ): Builder {
        return $query->where(
            'company',
            $company
        );
    }

    // ==========================================
    // WORKER PROFILE COMPLETENESS
    // ==========================================

    public function hasEmergencyContact(): bool
    {
        return filled($this->emergency_first_name)
            && filled($this->emergency_last_name);
    }

    public function hasCompleteProfile(): bool
    {
        return filled($this->first_name)
            && filled($this->last_name)
            && filled($this->position)
            && $this->hasEmergencyContact();
    }
}
