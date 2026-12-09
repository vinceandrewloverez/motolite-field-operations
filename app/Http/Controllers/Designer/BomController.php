<?php

namespace App\Http\Controllers\Designer;

use App\Http\Controllers\Controller;
use App\Models\Project;
use Inertia\Inertia;

class BomController extends Controller
{
    public function index()
    {
        $projects = Project::query()
            ->with([
                'documents' => function ($query) {
                    $query
                        ->where('document_type', 'bom')
                        ->with([
                            'bomItems' => function ($items) {
                                $items
                                    ->orderBy('source_row')
                                    ->orderBy('id');
                            },
                            'uploader:id,name',
                        ])
                        ->latest('id');
                },
            ])
            ->latest('id')
            ->get()
            ->map(function ($project) {

                // Retrieve all active BOM documents.

                $activeBoms = $project->documents
                    ->filter(
                        fn ($document) =>
                            $document->isActive()
                    )
                    ->values();

                // Retrieve active BOMs with saved materials.

                $readyBoms = $activeBoms
                    ->filter(
                        fn ($document) =>
                            $document->bomItems->isNotEmpty()
                    );

                $materials = $activeBoms
                    ->flatMap(
                        fn ($document) =>
                            $document->bomItems
                    );

                // Determine project BOM readiness.

                $readiness = match (true) {
                    $activeBoms->isEmpty() =>
                        'awaiting_bom',

                    $readyBoms->count() !== $activeBoms->count() =>
                        'needs_review',

                    default =>
                        'ready',
                };

                return [
                    'id' => $project->id,

                    'project_code' =>
                        $project->project_code,

                    'project_name' =>
                        $project->project_name,

                    'client_name' =>
                        $project->client_name,

                    'classification' =>
                        $project->classification,

                    'status' =>
                        $project->status?->value,

                    'current_stage' =>
                        $project->current_stage?->value,

                    // BOM Readiness

                    'readiness' => $readiness,

                    'is_ready' =>
                        $readiness === 'ready',

                    'active_bom_count' =>
                        $activeBoms->count(),

                    'total_materials' =>
                        $materials->count(),

                    'missing_codes' =>
                        $materials->filter(
                            fn ($item) =>
                                blank($item->material_code)
                        )->count(),

                    'manual_pr_count' =>
                        $materials->where(
                            'is_manual_pr',
                            true
                        )->count(),

                    'unverified_count' =>
                        $materials->where(
                            'is_verified',
                            false
                        )->count(),

                    // BOM Documents and Revision History

                    'documents' => $project->documents
                        ->map(function ($document) {

                            return [
                                'id' => $document->id,

                                'title' =>
                                    $document->title,

                                'original_name' =>
                                    $document->original_name,

                                'file_size' =>
                                    $document->file_size,

                                'revision' =>
                                    $document->revision,

                                'remarks' =>
                                    $document->remarks,

                                'is_active' =>
                                    $document->isActive(),

                                'document_status' =>
                                    $document->document_status,

                                'replaces_document_id' =>
                                    $document->replaces_document_id,

                                'uploaded_by' =>
                                    $document->uploader?->name,

                                'created_at' =>
                                    $document->created_at
                                        ?->toISOString(),

                                'superseded_at' =>
                                    $document->superseded_at
                                        ?->toISOString(),

                                'archived_at' =>
                                    $document->archived_at
                                        ?->toISOString(),

                                'material_count' =>
                                    $document->bomItems->count(),

                                // Extracted Material Records

                                'items' => $document->bomItems
                                    ->map(function ($item) {
                                        return [
                                            'id' => $item->id,

                                            'material_code' =>
                                                $item->material_code,

                                            'description' =>
                                                $item->description,

                                            'quantity' =>
                                                $item->quantity,

                                            'unit' =>
                                                $item->unit,

                                            'source_row' =>
                                                $item->source_row,

                                            'is_manual_pr' =>
                                                $item->is_manual_pr,

                                            'is_verified' =>
                                                $item->is_verified,
                                        ];
                                    })
                                    ->values(),

                                // Existing Document Endpoints

                                'download_url' => route(
                                    'designer.projects.documents.download',
                                    [
                                        'project' =>
                                            $document->project_id,

                                        'document' =>
                                            $document->id,
                                    ]
                                ),

                                'preview_url' => route(
                                    'designer.projects.documents.preview',
                                    [
                                        'project' =>
                                            $document->project_id,

                                        'document' =>
                                            $document->id,
                                    ]
                                ),
                            ];
                        })
                        ->values(),

                    'project_url' => route(
                        'designer.projects.show',
                        [
                            'project' => $project->id,
                        ]
                    ),
                ];
            })
            ->values();

        return Inertia::render(
            'designer/bill-of-materials',
            [
                'projects' => $projects,
            ]
        );
    }
}