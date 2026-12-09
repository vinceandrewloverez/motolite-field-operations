<?php

namespace App\Http\Controllers\Planner;

use App\Http\Controllers\Controller;
use App\Models\Project;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $projects = Project::query()
            ->with([
                'documents' => function ($query) {
                    $query->active()
                        ->withCount('bomItems');
                },
                'creator:id,name',
            ])
            ->latest('id')
            ->get()
            ->map(function ($project) {

                $status = $project->status?->value;

                $activeBoms = $project->documents
                    ->where('document_type', 'bom');

                $bomReady = $activeBoms->isNotEmpty()
                    && $activeBoms->every(
                        fn ($document) =>
                            $document->bom_items_count > 0
                    );

                $hasSchedule =
                    $project->start_date !== null
                    && $project->target_date !== null
                    && $project->target_date
                        ->greaterThanOrEqualTo(
                            $project->start_date
                        );

                $isOverdue =
                    $project->target_date !== null
                    && $project->target_date->lt(today())
                    && $status !== 'completed';

                return [
                    'id' => $project->id,
                    'project_code' => $project->project_code,
                    'project_name' => $project->project_name,
                    'client_name' => $project->client_name,
                    'classification' => $project->classification,

                    // Project lifecycle
                    'status' => $status,
                    'status_label' => $project->status?->label(),
                    'current_stage' => $project->current_stage?->value,
                    'stage_label' => $project->current_stage?->label(),

                    'progress' => max(
                        0,
                        min(100, (int) $project->progress)
                    ),

                    'hold_reason' => $project->hold_reason,

                    // Gantt chart schedule
                    'start_date' =>
                        $project->start_date?->format('Y-m-d'),

                    'target_date' =>
                        $project->target_date?->format('Y-m-d'),

                    'completed_at' =>
                        $project->completed_at?->format('Y-m-d'),

                    'has_schedule' => $hasSchedule,
                    'is_overdue' => $isOverdue,

                    // Documentation readiness
                    'bom_ready' => $bomReady,

                    'plans_uploaded' =>
                        $project->documents->contains(
                            'document_type',
                            'plans_drawings'
                        ),

                    'active_bom_count' =>
                        $activeBoms->count(),

                    'material_count' =>
                        $activeBoms->sum('bom_items_count'),

                    'created_by' =>
                        $project->creator?->name,
                ];
            })
            ->values();

        // Dashboard statistics
        $stats = [
            'totalProjects' => $projects->count(),

            'planned' => $projects
                ->where('status', 'planned')
                ->count(),

            'mobilizing' => $projects
                ->where('status', 'mobilizing')
                ->count(),

            'ongoing' => $projects
                ->where('status', 'ongoing')
                ->count(),

            'onHold' => $projects
                ->where('status', 'on_hold')
                ->count(),

            'completed' => $projects
                ->where('status', 'completed')
                ->count(),

            'overdue' => $projects
                ->where('is_overdue', true)
                ->count(),

            'unscheduled' => $projects
                ->where('has_schedule', false)
                ->count(),
        ];

        // Upcoming deadlines
        $upcomingDeadlines = $projects
            ->filter(function ($project) {
                return $project['target_date'] !== null
                    && $project['status'] !== 'completed'
                    && !$project['is_overdue'];
            })
            ->sortBy('target_date')
            ->take(5)
            ->values();

        // Overdue projects
        $overdueProjects = $projects
            ->where('is_overdue', true)
            ->sortBy('target_date')
            ->values();

        // Unscheduled projects
        $unscheduledProjects = $projects
            ->where('has_schedule', false)
            ->values();

        return Inertia::render('planner/dashboard', [
            'projects' => $projects,
            'stats' => $stats,
            'upcomingDeadlines' => $upcomingDeadlines,
            'overdueProjects' => $overdueProjects,
            'unscheduledProjects' => $unscheduledProjects,
        ]);
    }
}