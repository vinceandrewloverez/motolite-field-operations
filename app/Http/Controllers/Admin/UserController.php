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
                    'first_name',
                    'last_name',
                    'name',
                    'username',
                    'email',
                    'role',
                    'must_change_password',
                    'password_changed_at',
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
            'first_name' => [
                'required',
                'string',
                'max:125',
            ],

            'last_name' => [
                'required',
                'string',
                'max:125',
            ],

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

            $user->first_name = trim($validated['first_name']);
            $user->last_name = trim($validated['last_name']);

            $user->name = $user->first_name . ' ' . $user->last_name;

            $user->username = $validated['username'];
            $user->email = $validated['email'];
            $user->role = UserRole::from($validated['role']);

            // Store the generated temporary password securely.
            $user->password = Hash::make($validated['password']);

            $user->must_change_password = true;
            $user->password_changed_at = null;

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
            'first_name' => [
                'required',
                'string',
                'max:125',
            ],

            'last_name' => [
                'required',
                'string',
                'max:125',
            ],

            'username' => [
                'required',
                'string',
                'max:50',
                'regex:/^[a-zA-Z0-9._-]+$/',
                Rule::unique('users', 'username')
                    ->ignore($user->id),
            ],

            'email' => [
                'required',
                'email',
                'max:255',
                Rule::unique('users', 'email')
                    ->ignore($user->id),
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

        // Prevent administrators from changing their own role.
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

            $firstName = trim($validated['first_name']);
            $lastName = trim($validated['last_name']);
            $fullName = $firstName . ' ' . $lastName;

            // Track name changes.
            if ($user->name !== $fullName) {
                $changes[] = "Name: {$user->name} → {$fullName}";
            }

            if ($user->first_name !== $firstName) {
                $changes[] = 'First name updated';
            }

            if ($user->last_name !== $lastName) {
                $changes[] = 'Last name updated';
            }

            // Track username changes.
            if ($user->username !== $validated['username']) {
                $changes[] =
                    "Username: {$user->username} → {$validated['username']}";
            }

            // Track email changes.
            if ($user->email !== $validated['email']) {
                $changes[] =
                    "Email: {$user->email} → {$validated['email']}";

                $user->email_verified_at = null;
            }

            // Track role changes.
            $newRole = UserRole::from($validated['role']);

            if ($user->role !== $newRole) {
                $changes[] =
                    "Role: {$user->role->label()} → {$newRole->label()}";
            }

            $user->first_name = $firstName;
            $user->last_name = $lastName;
            $user->name = $fullName;

            $user->username = $validated['username'];
            $user->email = $validated['email'];
            $user->role = $newRole;

            // Reset temporary password only when requested.
            if (!empty($validated['password'])) {
                $user->password = Hash::make(
                    $validated['password']
                );

                $user->must_change_password = true;
                $user->password_changed_at = null;
                $user->remember_token = null;

                $changes[] = 'Temporary password reset';
            }

            $user->save();

            // Never include passwords in activity logs.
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
        // Prevent administrators from deleting themselves.
        if ($request->user()->id === $user->id) {
            throw ValidationException::withMessages([
                'delete' => 'You cannot delete your own account.',
            ]);
        }

        DB::transaction(function () use ($user) {
            $name = $user->name;
            $username = $user->username;
            $role = $user->role->label();

            // Remove active database sessions.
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