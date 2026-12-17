<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local')) {
            return;
        }

        $users = [
            [
                'name' => 'System Administrator',
                'email' => 'admin@example.test',
                'role' => UserRole::SystemAdmin,
            ],
            [
                'name' => 'Designer',
                'email' => 'designer@example.test',
                'role' => UserRole::Designer,
            ],
            [
                'name' => 'Project Planner',
                'email' => 'planner@example.test',
                'role' => UserRole::ProjectPlanner,
            ],
            [
                'name' => 'Foreman',
                'email' => 'foreman@example.test',
                'role' => UserRole::Foreman,
            ],
            [
                'name' => 'Worker',
                'email' => 'worker@example.test',
                'role' => UserRole::Worker,
            ],
            [
                'name' => 'Warehouseman',
                'email' => 'warehouse@example.test',
                'role' => UserRole::Warehouseman,
            ],
        ];

        foreach ($users as $data) {
            $user = User::firstOrNew([
                'email' => $data['email'],
            ]);

            $user->name = $data['name'];
            $user->role = $data['role'];
            $user->email_verified_at = now();
            $user->password = Hash::make('Password123!');
            $user->save();
        }
    }
}
