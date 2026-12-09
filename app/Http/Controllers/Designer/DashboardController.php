<?php

namespace App\Http\Controllers\Designer;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\ProjectDocument;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        // ==========================================
        // RETRIEVE PROJECTS AND ACTIVE DOCUMENTS
        // ==========================================

        $projects = Project::query()
            ->with([
                'documents' => function ($query) {
                    $query->active()
                        ->withCount('bomItems');
                },
            ])
            ->latest()
            ->get()
            ->map(function ($project) {

                // BOM must contain saved material records.
                $bomUploaded = $project->documents
                    ->contains(function ($document) {
                        return $document->document_type === 'bom'
                            && $document->bom_items_count > 0;
                    });

                // Check active Plans & Drawings.
                $plansUploaded = $project->documents
                    ->contains(
                        'document_type',
                        'plans_drawings'
                    );

                return [
                    'id' => $project->id,

                    'project_code' =>
                        $project->project_code,

                    'project_name' =>
                        $project->project_name,

                    'client' =>
                        $project->client_name,

                    'client_name' =>
                        $project->client_name,

                    'status' =>
                        $project->status?->value,

                    'current_stage' =>
                        $project->current_stage?->value,

                    'bom_uploaded' =>
                        $bomUploaded,

                    'plans_uploaded' =>
                        $plansUploaded,

                    'proposal_uploaded' =>
                        $project->documents->contains(
                            'document_type',
                            'proposal'
                        ),
                ];
            });

        // ==========================================
        // DASHBOARD STATISTICS
        // ==========================================

        $totalProjects = $projects->count();

        $uploadedBoms = $projects
            ->where('bom_uploaded', true)
            ->count();

        $uploadedPlans = $projects
            ->where('plans_uploaded', true)
            ->count();

        $completedProjects = $projects
            ->filter(function ($project) {
                return $project['bom_uploaded']
                    && $project['plans_uploaded'];
            })
            ->count();

        $stats = [
            'totalProjects' => $totalProjects,

            'assignedProjects' => $totalProjects,

            'uploadedBoms' => $uploadedBoms,

            'uploadedPlans' => $uploadedPlans,

            'pendingBoms' =>
                $totalProjects - $uploadedBoms,

            'pendingPlans' =>
                $totalProjects - $uploadedPlans,

            'completedDesigns' =>
                $completedProjects,

            'pendingDocuments' =>
                $totalProjects - $completedProjects,

            'completionRate' =>
                $totalProjects > 0
                    ? round(
                        ($completedProjects / $totalProjects) * 100
                    )
                    : 0,
        ];

        // ==========================================
        // RECENT DOCUMENTATION ACTIVITY
        // ==========================================

        $recentDocuments = ProjectDocument::query()
            ->with([
                'project:id,project_code,project_name',
                'uploader:id,name',
            ])
            ->whereIn('document_type', [
                'bom',
                'plans_drawings',
            ])
            ->latest('created_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get()
            ->map(function ($document) {
                return [
                    'id' => $document->id,

                    'project_id' =>
                        $document->project_id,

                    'project_code' =>
                        $document->project?->project_code,

                    'project_name' =>
                        $document->project?->project_name,

                    'document_type' =>
                        $document->document_type,

                    'title' =>
                        $document->title,

                    'original_name' =>
                        $document->original_name,

                    'revision' =>
                        $document->revision,

                    'is_active' =>
                        $document->isActive(),

                    'document_status' =>
                        $document->document_status,

                    'uploaded_by' =>
                        $document->uploader?->name,

                    'created_at' =>
                        $document->created_at?->toISOString(),
                ];
            });

        // ==========================================
        // RENDER DESIGNER DASHBOARD
        // ==========================================

        return Inertia::render('designer/dashboard', [
            'projects' => $projects,
            'stats' => $stats,
            'recentDocuments' => $recentDocuments,
        ]);
    }
}