<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(): Response
    {
        // Actual number of registered users
        $totalUsers = User::count();

        // Actual authenticated sessions in the last 15 minutes
        $activeSessions = config('session.driver') === 'database'
            ? DB::connection(config('session.connection'))
                ->table(config('session.table', 'sessions'))
                ->whereNotNull('user_id')
                ->where('last_activity', '>=', now()->subMinutes(15)->timestamp)
                ->count()
            : null;

        // Actual user count per role
        $roleCounts = DB::table('users')
            ->select('role', DB::raw('COUNT(*) as total'))
            ->groupBy('role')
            ->pluck('total', 'role');

        // Latest registered users
        $recentUsers = User::query()
            ->select([
                'id',
                'name',
                'username',
                'role',
                'created_at',
            ])
            ->latest('created_at')
            ->limit(10)
            ->get();

        return Inertia::render('admin/dashboard', [
            'stats' => [
                'totalUsers' => $totalUsers,
                'activeSessions' => $activeSessions,
                'totalRoles' => count(UserRole::cases()),
            ],
            'roleCounts' => $roleCounts,
            'recentUsers' => $recentUsers,
        ]);
    }
}
