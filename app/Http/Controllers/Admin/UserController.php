<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    // READ
    public function index(): Response
    {
        return Inertia::render('admin/users', [
            'users' => User::query()
                ->select([
                    'id',
                    'name',
                    'username',
                    'email',
                    'role',
                    'created_at',
                    'updated_at',
                ])
                ->orderBy('name')
                ->get(),

            'roles' => collect(UserRole::cases())
                ->map(fn ($role) => [
                    'value' => $role->value,
                    'label' => $role->label(),
                ]),
        ]);
    }

    // CREATE
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],

            'username' => [
                'required',
                'string',
                'max:50',
                'regex:/^[a-zA-Z0-9._-]+$/',
                'unique:users,username',
            ],

            'email' => [
                'required',
                'email',
                'max:255',
                'unique:users,email',
            ],

            'role' => [
                'required',
                Rule::enum(UserRole::class),
            ],

            'password' => [
                'required',
                'confirmed',
                Password::min(8),
            ],
        ]);

        DB::transaction(function () use ($validated) {
            $user = new User();

            $user->name = $validated['name'];
            $user->username = $validated['username'];
            $user->email = $validated['email'];
            $user->role = UserRole::from($validated['role']);
            $user->password = Hash::make($validated['password']);

            $user->save();

            ActivityLog::record(
                'create',
                'User Management',
                "Created user account: {$user->name} "
                ."(@{$user->username}) with role "
                ."{$user->role->label()}."
            );
        });

        return redirect()
            ->route('admin.users')
            ->with('success', 'User created successfully.');
    }

    // UPDATE
    public function update(
        Request $request,
        User $user
    ): RedirectResponse {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],

            'username' => [
                'required',
                'string',
                'max:50',
                'regex:/^[a-zA-Z0-9._-]+$/',
                Rule::unique('users', 'username')->ignore($user->id),
            ],

            'email' => [
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email')->ignore($user->id),
            ],

            'role' => [
                'required',
                Rule::enum(UserRole::class),
            ],

            'password' => [
                'nullable',
                'confirmed',
                Password::min(8),
            ],
        ]);

        // Prevent administrators from changing their own role
        if (
            $request->user()->id === $user->id &&
            $validated['role'] !== $user->role->value
        ) {
            throw ValidationException::withMessages([
                'role' => 'You cannot change your own administrator role.',
            ]);
        }

        DB::transaction(function () use ($validated, $user) {
            $changes = [];

            // Track name changes
            if ($user->name !== $validated['name']) {
                $changes[] = "Name: {$user->name} → {$validated['name']}";
            }

            // Track username changes
            if ($user->username !== $validated['username']) {
                $changes[] = "Username: {$user->username} → {$validated['username']}";
            }

            // Track email changes
            if ($user->email !== $validated['email']) {
                $changes[] = "Email: {$user->email} → {$validated['email']}";
                $user->email_verified_at = null;
            }

            // Track role changes
            $newRole = UserRole::from($validated['role']);

            if ($user->role !== $newRole) {
                $changes[] = "Role: {$user->role->label()} → {$newRole->label()}";
            }

            $user->name = $validated['name'];
            $user->username = $validated['username'];
            $user->email = $validated['email'];
            $user->role = $newRole;

            // Update password without exposing it in activity logs
            if (!empty($validated['password'])) {
                $user->password = Hash::make($validated['password']);
                $user->remember_token = null;

                $changes[] = 'Password updated';
            }

            $user->save();

            // Record only actual changes
            if (!empty($changes)) {
                ActivityLog::record(
                    'update',
                    'User Management',
                    "Updated user account: {$user->name} "
                    ."(@{$user->username}). "
                    .implode('; ', $changes).'.'
                );
            }
        });

        return redirect()
            ->route('admin.users')
            ->with('success', 'User updated successfully.');
    }

    // DELETE
    public function destroy(
        Request $request,
        User $user
    ): RedirectResponse {
        // Prevent administrators from deleting themselves
        if ($request->user()->id === $user->id) {
            throw ValidationException::withMessages([
                'delete' => 'You cannot delete your own account.',
            ]);
        }

        DB::transaction(function () use ($user) {
            $name = $user->name;
            $username = $user->username;
            $role = $user->role->label();

            // Remove active database sessions
            if (config('session.driver') === 'database') {
                DB::connection(config('session.connection'))
                    ->table(config('session.table', 'sessions'))
                    ->where('user_id', $user->id)
                    ->delete();
            }

            $user->delete();

            ActivityLog::record(
                'delete',
                'User Management',
                "Deleted user account: {$name} "
                ."(@{$username}) with role {$role}."
            );
        });

        return redirect()
            ->route('admin.users')
            ->with('success', 'User deleted successfully.');
    }
}