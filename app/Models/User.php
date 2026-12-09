<?php

namespace App\Models;

use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property UserRole $role
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden([
    'password',
    'two_factor_secret',
    'two_factor_recovery_codes',
    'remember_token'
])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    // ==========================================
    // ATTRIBUTE CASTS
    // ==========================================

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',

            /* @chisel-2fa */
            'two_factor_confirmed_at' => 'datetime',
            /* @end-chisel-2fa */

            'role' => UserRole::class,
        ];
    }

    // ==========================================
    // ROLE AND ACCESS CONTROL
    // ==========================================

    public function hasRole(UserRole ...$roles): bool
    {
        return in_array($this->role, $roles, true);
    }

    public function isAdmin(): bool
    {
        return $this->role === UserRole::SystemAdmin;
    }

    public function canAccessModule(string $module): bool
    {
        return in_array(
            $module,
            $this->role->modules(),
            true
        );
    }

    // ==========================================
    // FOREMAN DEPLOYMENTS
    // ==========================================

    public function assignedDeployments(): HasMany
    {
        return $this->hasMany(
            Deployment::class,
            'foreman_id'
        );
    }

    public function activeDeployments(): HasMany
    {
        return $this->assignedDeployments()
            ->whereIn('status', [
                'ready',
                'deployed',
            ]);
    }

    // ==========================================
    // PROJECT PLANNER DEPLOYMENTS
    // ==========================================

    public function preparedDeployments(): HasMany
    {
        return $this->hasMany(
            Deployment::class,
            'prepared_by'
        );
    }

    // ==========================================
    // WORKER ASSIGNMENTS
    // ==========================================

    public function workerAssignments(): HasMany
    {
        return $this->hasMany(
            DeploymentWorker::class,
            'assigned_by'
        );
    }
}