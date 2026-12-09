<?php

namespace App\Http\Controllers\Designer;

use App\Http\Controllers\Controller;
use App\Models\ProjectDocument;
use Inertia\Inertia;

class PlansDrawingsController extends Controller
{
    public function index()
    {
        $documents = ProjectDocument::query()
            ->where('document_type', 'plans_drawings')
            ->active()
            ->with([
                'project:id,project_code,project_name,client_name',
                'uploader:id,name',
            ])
            ->latest('created_at')
            ->orderByDesc('id')
            ->get()
            ->map(function ($document) {

                $extension = strtolower(
                    pathinfo(
                        $document->original_name,
                        PATHINFO_EXTENSION
                    )
                );

                $fileType = match ($extension) {
                    'pdf' => 'pdf',
                    'dwg', 'dxf' => 'cad',
                    'png', 'jpg', 'jpeg' => 'image',
                    default => 'other',
                };

                return [
                    'id' => $document->id,

                    'project_id' => $document->project_id,

                    'project_code' =>
                        $document->project?->project_code,

                    'project_name' =>
                        $document->project?->project_name,

                    'client_name' =>
                        $document->project?->client_name,

                    'title' => $document->title,

                    'original_name' =>
                        $document->original_name,

                    'file_type' => $fileType,

                    'extension' => $extension,

                    'mime_type' => $document->mime_type,

                    'file_size' => $document->file_size,

                    'revision' => $document->revision,

                    'remarks' => $document->remarks,

                    'uploaded_by' =>
                        $document->uploader?->name,

                    'created_at' =>
                        $document->created_at?->toISOString(),

                    'can_preview' => in_array(
                        $fileType,
                        ['pdf', 'image'],
                        true
                    ),

                    'preview_url' => route(
                        'designer.projects.documents.preview',
                        [
                            'project' => $document->project_id,
                            'document' => $document->id,
                        ]
                    ),

                    'download_url' => route(
                        'designer.projects.documents.download',
                        [
                            'project' => $document->project_id,
                            'document' => $document->id,
                        ]
                    ),

                    'project_url' => route(
                        'designer.projects.show',
                        [
                            'project' => $document->project_id,
                        ]
                    ),
                ];
            });

        return Inertia::render(
            'designer/plans-drawings',
            [
                'documents' => $documents,
            ]
        );
    }
}