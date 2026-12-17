<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ActivityLog extends Model
{
    protected $fillable = [
        'user_id',
        'user_name',
        'username',
        'role',
        'action',
        'module',
        'description',
        'ip_address',
    ];

    public static function record(
        string $action,
        string $module,
        string $description,
        ?User $user = null
    ): void {
        $user ??= auth()->user();

        static::create([
            'user_id' => $user?->id,
            'user_name' => $user?->name,
            'username' => $user?->username,
            'role' => $user?->role?->value,
            'action' => $action,
            'module' => $module,
            'description' => $description,
            'ip_address' => request()->ip(),
        ]);
    }
}
