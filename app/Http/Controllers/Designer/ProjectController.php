<?php

namespace App\Http\Controllers\Designer;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use App\Http\Controllers\Controller;
use App\Models\Project;
use Inertia\Inertia;

class ProjectController extends Controller
{
    public function index()
    {
        return Inertia::render('designer/projects', [
            'projects' => Project::with([
                'creator:id,name',
                'documents' => fn ($q) => $q->withCount('bomItems'),
            ])->withCount('documents')->latest()->get(),
            'options' => $this->options(),
        ]);
    }

    public function show(Project $project)
    {
        $project->load([
            'creator:id,name',
            'documents' => fn ($q) => $q->latest('id'),
            'documents.bomItems' => fn ($q) => $q->orderBy('source_row')->orderBy('id'),
        ]);
        $project->loadCount('documents');

        return Inertia::render('designer/project-details', [
            'project' => $project,
            'options' => $this->options(),
        ]);
    }

    private function options(): array
    {
        return [
            'system_types' => [
                'grid_tied' => 'Grid-Tied',
                'hybrid' => 'Hybrid',
                'off_grid' => 'Off-Grid',
                'bess' => 'BESS',
            ],
            'statuses' => collect(ProjectStatus::cases())->mapWithKeys(fn ($status) => [$status->value => $status->label()])->all(),
            'stages' => collect(ProjectStage::cases())->map(fn ($stage) => [
                'value' => $stage->value,
                'label' => $stage->label(),
                'roles' => $stage->responsibleRoles(),
            ])->values()->all(),
        ];
    }
}
