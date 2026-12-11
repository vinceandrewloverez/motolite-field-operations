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
 * @property string|null $first_name
 * @property string|null $last_name
 * @property string $name
 * @property string|null $username
 * @property string $email
 * @property UserRole $role
 * @property string|null $password
 * @property bool $must_change_password
 * @property Carbon|null $password_changed_at
 * @property Carbon|null $email_verified_at
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'first_name',
    'last_name',
    'name',
    'username',
    'email',
    'password',
])]
#[Hidden([
    'password',
    'two_factor_secret',
    'two_factor_recovery_codes',
    'remember_token',
])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    // ==========================================
    // MODEL EVENTS
    // ==========================================

    protected static function booted(): void
    {
        static::saving(function (User $user) {
            if (
                $user->isDirty(['first_name', 'last_name']) &&
                filled($user->first_name) &&
                filled($user->last_name)
            ) {
                $user->first_name = trim($user->first_name);
                $user->last_name = trim($user->last_name);

                $user->name = trim(
                    $user->first_name . ' ' . $user->last_name
                );
            }
        });
    }

    // ==========================================
    // ATTRIBUTE CASTS
    // ==========================================

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'must_change_password' => 'boolean',
            'password_changed_at' => 'datetime',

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