<?php

namespace App\Http\Controllers\Designer;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\ProjectDocument;
use App\Models\ProjectStageLog;
use App\Services\BomParserService;
use App\Services\MaterialValidationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class DocumentController extends Controller
{
    // ==========================================
    // PARSE BOM BEFORE UPLOADING
    // ==========================================

    public function validateBom(Request $request, Project $project, MaterialValidationService $validator)
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:5000'],
            'items.*.material_code' => ['nullable', 'string', 'max:255'],
            'items.*.description' => ['nullable', 'string'],
            'items.*.quantity' => ['nullable', 'string', 'max:100'],
            'items.*.unit' => ['nullable', 'string', 'max:50'],
            'items.*.source_row' => ['nullable', 'integer', 'min:0'],
        ]);

        return response()->json(['items' => $validator->validateItems($validated['items'], true)]);
    }

    public function previewBom(
        Request $request,
        Project $project,
        BomParserService $bomParser
    ) {
        $request->validate([
            'file' => [
                'required',
                'file',
                'max:10240',
                'mimes:xlsx,xls,csv',
            ],
        ]);

        $file = $request->file('file');

        try {
            $items = $bomParser->parse(
                $file->getRealPath()
            );
        } catch (ValidationException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            report($exception);

            throw ValidationException::withMessages([
                'file' => 'Unable to parse the BOM file.',
            ]);
        }

        $request->session()->put(
            "bom_preview.{$project->id}",
            [
                'hash' => hash_file(
                    'sha256',
                    $file->getRealPath()
                ),
                'user_id' => $request->user()->id,
                'expires_at' => now()->addHour()->timestamp,
            ]
        );

        return response()->json([
            'filename' => $file->getClientOriginalName(),
            'total_items' => count($items),
            'items' => $items,
        ]);
    }

    // ==========================================
    // CREATE DOCUMENT
    // ==========================================

    public function store(
        Request $request,
        Project $project
    ) {
        return $this->saveDocument(
            $request,
            $project
        );
    }

    // ==========================================
    // REPLACE DOCUMENT
    // ==========================================

    public function replace(
        Request $request,
        Project $project,
        ProjectDocument $document
    ) {
        $this->verifyDocument($project, $document);

        $this->ensureEditable($document);

        $request->merge([
            'document_type' => $document->document_type,
        ]);

        return $this->saveDocument(
            $request,
            $project,
            $document
        );
    }

    // ==========================================
    // EDIT DOCUMENT DETAILS
    // ==========================================

    public function update(
        Request $request,
        Project $project,
        ProjectDocument $document
    ) {
        $this->verifyDocument($project, $document);

        $validated = $request->validate([
            'title' => [
                'required',
                'string',
                'max:255',
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        DB::transaction(function () use (
            $document,
            $validated,
            $project,
            $request
        ) {
            $project = Project::query()->lockForUpdate()->findOrFail($project->id);
            abort_if($project->isCompleted(), 403, 'Completed projects are read-only.');
            $lockedDocument = ProjectDocument::query()
                ->lockForUpdate()
                ->findOrFail($document->id);

            $this->ensureEditable($lockedDocument);

            $lockedDocument->update([
                'title' => $validated['title'],
                'remarks' => $validated['remarks'] ?? null,
                'review_status' => ProjectDocument::REVIEW_PENDING,
                'reviewed_by' => null,
                'reviewed_at' => null,
                'review_remarks' => null,
            ]);
            $this->invalidateHandover($project, $request->user()->id);
        });

        return back()->with(
            'success',
            'Document details updated successfully.'
        );
    }

    // ==========================================
    // EDIT SAVED BOM MATERIALS
    // ==========================================

    public function updateBomItems(
        Request $request,
        Project $project,
        ProjectDocument $document
    ) {
        $this->verifyDocument($project, $document);

        abort_unless(
            $document->document_type === 'bom',
            403
        );

        $this->ensureEditable($document);

        $this->decodeItems($request);

        $validated = $request->validate(
            array_merge(
                $this->bomItemRules(),
                [
                    'remarks' => [
                        'nullable',
                        'string',
                        'max:2000',
                    ],
                ]
            )
        );

        DB::transaction(function () use (
            $request,
            $project,
            $document,
            $validated
        ) {
            $project = Project::query()->lockForUpdate()->findOrFail($project->id);
            abort_if($project->isCompleted(), 403, 'Completed projects are read-only.');
            $this->ensureBomUnlocked($project, $document);

            $previous = ProjectDocument::query()
                ->lockForUpdate()
                ->findOrFail($document->id);

            $this->ensureEditable($previous);

            // Create a new revision while retaining
            // the original uploaded Excel attachment.

            $revision = new ProjectDocument([
                'project_id' => $project->id,

                'document_type' => 'bom',

                'title' => $previous->title,

                'original_name' => $previous->original_name,

                'file_path' => $previous->file_path,

                'mime_type' => $previous->mime_type,

                'file_size' => $previous->file_size,

                'remarks' => $validated['remarks']
                    ?? $previous->remarks,

                'is_active' => true,

                'revision' => $previous->revision + 1,

                'replaces_document_id' => $previous->id,

                'superseded_at' => null,
            ]);

            $revision->uploaded_by =
                $request->user()->id;

            $revision->save();

            $this->saveBomItems(
                $revision,
                $project,
                $validated['items']
            );

            // Preserve the previous material records.

            $previous->update([
                'is_active' => false,
                'superseded_at' => now(),
            ]);
            $this->invalidateHandover($project, $request->user()->id);
        });

        return back()->with(
            'success',
            'BOM materials updated. A new revision was created.'
        );
    }

    // ==========================================
    // ARCHIVE DOCUMENT
    // ==========================================

    public function destroy(
        Request $request,
        Project $project,
        ProjectDocument $document
    ) {
        $this->verifyDocument($project, $document);

        $validated = $request->validate([
            'archive_reason' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        DB::transaction(function () use (
            $request,
            $project,
            $document,
            $validated
        ) {
            $project = Project::query()->lockForUpdate()->findOrFail($project->id);
            abort_if($project->isCompleted(), 403, 'Completed projects are read-only.');

            $lockedDocument = ProjectDocument::query()
                ->lockForUpdate()
                ->findOrFail($document->id);

            $this->ensureEditable($lockedDocument);

            if ($lockedDocument->document_type === 'bom') {
                $this->ensureBomUnlocked($project, $lockedDocument);
            }

            $lockedDocument->update([
                'is_active' => false,

                'archived_at' => now(),

                'archived_by' => $request->user()->id,

                'archive_reason' => $validated['archive_reason'] ?? null,
            ]);
            $this->invalidateHandover($project, $request->user()->id);
        });

        return back()->with(
            'success',
            'Document removed from active use and retained in history.'
        );
    }

    // ==========================================
    // SHARED UPLOAD AND REPLACEMENT LOGIC
    // ==========================================

    private function saveDocument(
        Request $request,
        Project $project,
        ?ProjectDocument $previousDocument = null
    ) {
        $isBom =
            $request->input('document_type') === 'bom';

        if ($isBom) {
            $this->decodeItems($request);
        }

        $rules = [
            'document_type' => [
                'required',
                Rule::in(ProjectDocument::uploadableTypes()),
            ],

            'file' => [
                'required',
                'file',
                'max:10240',

                Rule::when(
                    $isBom,
                    ['mimes:xlsx,xls,csv'],
                    ['mimes:pdf,dwg,dxf,png,jpg,jpeg,docx,xlsx,xls,csv']
                ),
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ];

        if ($isBom) {
            $rules = array_merge(
                $rules,
                $this->bomItemRules()
            );
        }

        $validated = $request->validate($rules);

        $file = $request->file('file');

        $documentType = $validated['document_type'];

        // Verify that the selected BOM was previewed.

        if ($isBom) {
            $preview = $request->session()->get(
                "bom_preview.{$project->id}"
            );

            if (
                ! $preview ||
                $preview['user_id'] !== $request->user()->id ||
                $preview['expires_at'] < now()->timestamp ||
                $preview['hash'] !== hash_file(
                    'sha256',
                    $file->getRealPath()
                )
            ) {
                throw ValidationException::withMessages([
                    'file' => 'Please preview the BOM again before uploading.',
                ]);
            }
        }

        // Store the new attachment privately.

        $path = $file->store(
            "projects/{$project->id}/{$documentType}",
            'local'
        );

        if (! $path) {
            throw ValidationException::withMessages([
                'file' => 'Unable to store the uploaded file.',
            ]);
        }

        try {
            DB::transaction(function () use (
                $request,
                $project,
                $validated,
                $file,
                $path,
                $documentType,
                $isBom,
                $previousDocument
            ) {
                $project = Project::query()->lockForUpdate()->findOrFail($project->id);
            abort_if($project->isCompleted(), 403, 'Completed projects are read-only.');

                if ($isBom && $previousDocument) {
                    $this->ensureBomUnlocked($project, $previousDocument);
                }

                $revision = 1;
                $previousId = null;
                $lockedDocument = null;

                if ($previousDocument) {
                    $lockedDocument =
                        ProjectDocument::query()
                            ->where(
                                'project_id',
                                $project->id
                            )
                            ->lockForUpdate()
                            ->findOrFail(
                                $previousDocument->id
                            );

                    $this->ensureEditable(
                        $lockedDocument
                    );

                    $revision =
                        $lockedDocument->revision + 1;

                    $previousId = $lockedDocument->id;
                }

                $document = new ProjectDocument([
                    'project_id' => $project->id,

                    'document_type' => $documentType,

                    'title' => pathinfo(
                        $file->getClientOriginalName(),
                        PATHINFO_FILENAME
                    ),

                    'original_name' => $file->getClientOriginalName(),

                    'file_path' => $path,

                    'mime_type' => $file->getMimeType(),

                    'file_size' => $file->getSize(),

                    'remarks' => $validated['remarks'] ?? null,

                    'is_active' => true,

                    'revision' => $revision,

                    'replaces_document_id' => $previousId,

                    'superseded_at' => null,
                ]);

                $document->uploaded_by =
                    $request->user()->id;

                $document->save();

                if ($isBom) {
                    $this->saveBomItems(
                        $document,
                        $project,
                        $validated['items']
                    );
                }

                // Supersede the previous version only
                // after the new version is saved.

                if ($lockedDocument) {
                    $lockedDocument->update([
                        'is_active' => false,
                        'superseded_at' => now(),
                    ]);
                }
                $this->invalidateHandover($project, $request->user()->id);
            });

        } catch (Throwable $exception) {
            Storage::disk('local')->delete($path);

            throw $exception;
        }

        if ($isBom) {
            $request->session()->forget(
                "bom_preview.{$project->id}"
            );
        }

        if ($previousDocument) {
            return back()->with(
                'success',
                'Document replaced successfully.'
            );
        }

        return back()->with(
            'success',
            $isBom
                ? 'BOM confirmed and uploaded successfully.'
                : 'Document uploaded successfully.'
        );
    }

    // ==========================================
    // PREVIEW SAVED DOCUMENT
    // ==========================================

    public function preview(
        Project $project,
        ProjectDocument $document
    ) {
        $this->verifyDocument($project, $document);

        if ($document->document_type === 'bom') {
            return response()->json([
                'id' => $document->id,

                'filename' => $document->original_name,

                'revision' => $document->revision,

                'is_active' => $document->isActive(),

                'status' => $document->document_status,

                'items' => app(MaterialValidationService::class)->validateItems(
                    $document->bomItems()
                        ->orderBy('source_row')
                        ->orderBy('id')
                        ->get()
                        ->toArray()
                ),
            ]);
        }

        $this->verifyFileExists($document);

        $mimeType = Storage::disk('local')->mimeType(
            $document->file_path
        );

        abort_unless(
            in_array(
                $mimeType,
                [
                    'application/pdf',
                    'image/png',
                    'image/jpeg',
                ],
                true
            ),
            415,
            'Preview unavailable. Please download the file.'
        );

        return Storage::disk('local')->response(
            $document->file_path,
            $document->original_name,
            [
                'Content-Type' => $mimeType,
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ],
            'inline'
        );
    }

    // ==========================================
    // DOWNLOAD ORIGINAL DOCUMENT
    // ==========================================

    public function download(
        Project $project,
        ProjectDocument $document
    ) {
        $this->verifyDocument($project, $document);

        $this->verifyFileExists($document);

        return Storage::disk('local')->download(
            $document->file_path,
            $document->original_name
        );
    }

    // ==========================================
    // SHARED BOM VALIDATION
    // ==========================================

    private function bomItemRules(): array
    {
        return [
            'items' => [
                'required',
                'array',
                'min:1',
                'max:5000',
            ],

            'items.*.material_code' => [
                'nullable',
                'string',
                'max:255',
            ],

            'items.*.description' => [
                'required',
                'string',
                'regex:/\S/u',
            ],

            'items.*.quantity' => [
                'required',
                'numeric',
                'decimal:0,4',
                'min:0.0001',
                'max:99999999999.9999',
            ],

            'items.*.unit' => [
                'required',
                'string',
                'max:50',
                'regex:/\S/u',
            ],

            'items.*.source_row' => [
                'nullable',
                'integer',
                'min:0',
                'max:1048576',
            ],
        ];
    }

    private function decodeItems(
        Request $request
    ): void {
        if (is_string($request->input('items'))) {
            $request->merge([
                'items' => json_decode(
                    $request->input('items'),
                    true
                ),
            ]);
        }
    }

    // ==========================================
    // SAVE REVIEWED BOM ITEMS
    // ==========================================

    private function saveBomItems(
        ProjectDocument $document,
        Project $project,
        array $items
    ): void {
        $items = app(MaterialValidationService::class)->validateItems($items);

        foreach ($items as $item) {
            $materialCode = trim(
                $item['material_code'] ?? ''
            );

            $document->bomItems()->create([
                'project_id' => $project->id,

                'material_code' => $materialCode !== ''
                        ? $materialCode
                        : null,

                'description' => trim($item['description']),

                'quantity' => $item['quantity'],

                'unit' => trim($item['unit']),

                'source_row' => $item['source_row'] ?? 0,

                'is_manual_pr' => strtoupper($materialCode)
                        === 'MANUAL PR',

                'is_verified' => (bool) $item['is_verified'],
            ]);
        }
    }

    // ==========================================
    // DOCUMENT OWNERSHIP VALIDATION
    // ==========================================

    // Caller holds the project lock in the same transaction.
    private function invalidateHandover(Project $project, int $actorId): void
    {
        if (! $project->hasAcceptedDesignHandover()) {
            return;
        }

        ProjectStageLog::create([
            'project_id' => $project->id,
            'performed_by' => $actorId,
            'from_stage' => $project->current_stage->value,
            'to_stage' => $project->current_stage->value,
            'from_status' => $project->status->value,
            'to_status' => $project->status->value,
            'action' => 'design_handover_invalidated',
            'remarks' => 'Design documentation changed. Handover requires reacceptance.',
        ]);
    }

    private function verifyDocument(
        Project $project,
        ProjectDocument $document
    ): void {
        abort_unless(
            (int) $document->project_id
                === (int) $project->id,
            404
        );
    }

    // ==========================================
    // DOCUMENT EDITABILITY VALIDATION
    // ==========================================

    private function ensureEditable(
        ProjectDocument $document
    ): void {
        abort_unless(
            in_array(
                $document->document_type,
                ProjectDocument::uploadableTypes(),
                true
            ),
            403
        );

        if (! $document->isActive()) {
            throw ValidationException::withMessages([
                'document' => 'Archived or superseded documents cannot be modified.',
            ]);
        }

    }

    // ==========================================
    // STORED FILE VALIDATION
    // ==========================================

    private function verifyFileExists(
        ProjectDocument $document
    ): void {
        abort_unless(
            Storage::disk('local')->exists(
                $document->file_path
            ),
            404,
            'Document file not found.'
        );
    }

    // Caller must hold the project row lock inside a transaction.
    private function ensureBomUnlocked(Project $project, ProjectDocument $document): void
    {
        $this->verifyDocument($project, $document);

        if ($document->bomItems()->whereHas('submittedRequisitionItems')->exists()) {
            throw ValidationException::withMessages([
                'document' => 'This BOM revision contains materials linked to submitted requisitions. '
                    .'Resolve those requisitions before replacing or archiving this revision.',
            ]);
        }
    }
}
