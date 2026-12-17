<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use Inertia\Inertia;
use Inertia\Response;

class ActivityLogController extends Controller
{
    public function index(): Response
    {
        return Inertia::render('admin/activity-logs', [
            'logs' => ActivityLog::query()
                ->latest('created_at')
                ->orderByDesc('id')
                ->limit(500)
                ->get(),

            'stats' => [
                'totalActivities' => ActivityLog::count(),

                'todayActivities' => ActivityLog::whereDate(
                    'created_at',
                    today()
                )->count(),

                'loginEvents' => ActivityLog::where(
                    'action',
                    'login'
                )->count(),
            ],
        ]);
    }
}
