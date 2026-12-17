<?php

namespace App\Http\Controllers\Planner;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\MaterialAllocation;
use App\Models\MaterialRequisitionItem;
use App\Models\Project;
use App\Models\ProjectDocument;
use Illuminate\Support\Facades\Storage;
use App\Models\ProjectStageLog;
use App\Services\ToolboxTalkScheduleService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ProjectController extends Controller
{
    private const JOB_TYPES = [
        'Installation',
        'Back Job',
        'Troubleshooting',
        'Reinstallation',
        'Site Assessment',
        'Maintenance / O&M',
        'Commissioning',
    ];

    private const CLASSIFICATIONS = [
        'Internal',
        'External',
    ];

    private const SITE_TYPES = [
        'Ground-mount',
        'Rooftop (Commercial)',
        'Rooftop (Residential)',
        'Carport',
        'Floating PV',
        'Hybrid / BESS',
    ];

    private const CLIENT_SEGMENTS = [
        'Residential',
        'Small Commercial',
        'Commercial',
        'Industrial',
    ];

    private const SYSTEM_TYPES = [
        'grid_tied' => 'Grid-Tied',
        'hybrid' => 'Hybrid',
        'off_grid' => 'Off-Grid',
        'bess' => 'BESS',
    ];

    // READ
    public function index(ToolboxTalkScheduleService $scheduleService, MaterialRequisitionController $requisitions, DeploymentController $deploymentController)
    {
        return Inertia::render('planner/projects', [
            'next_project_code' => $this->previewProjectCode(),
            'projects' => Project::with([
                'creator:id,name',
                'deployments.foreman:id,name',
                'deployments.preparer:id,name',
                'documents' => function ($query) {
                    $query->active()->withCount('bomItems');
                },
            ])
                ->withCount('documents')
                ->latest()
                ->get()
                ->map(function (Project $project) use ($scheduleService, $requisitions, $deploymentController) {
                    $activeBoms = $project->documents
                        ->where('document_type', 'bom');

                    $project->setAttribute('bom_ready',
                        $activeBoms->isNotEmpty() && $activeBoms->every(
                            fn ($document) => $document->bom_items_count > 0
                        )
                    );
                    $project->setAttribute('active_bom_count', $activeBoms->count());
                    $project->setAttribute('material_count', $activeBoms->sum('bom_items_count'));
                    $project->setAttribute('plans_uploaded', $project->documents->contains('document_type', 'plans_drawings'));

                    $summary = $project->designDocumentationSummary();
                    $accepted = $project->hasAcceptedDesignHandover() && $summary['all_verified'];
                    $project->setAttribute('design_documentation', $summary);
                    $project->setAttribute('design_handover_accepted', $accepted);
                    $project->setAttribute('can_accept_design_handover', ! $project->isCompleted() && ! $project->isOnHold() && $summary['all_verified'] && ! $accepted);
                    $completed = $this->completedStages($project);
                    $project->setAttribute('completed_stages', $completed);
                    $project->setAttribute('stage_completion', collect([
                        'registration', 'design_documentation', 'material_requisition',
                        'deployment_preparation', 'deployment',
                    ])->mapWithKeys(fn ($stage) => [$stage => in_array($stage, $completed, true)])->all());
                    $deployments = $project->deployments->whereNotIn('status', ['cancelled']);
                    $foremen = $deployments->pluck('foreman.name')->filter()->unique()->values()->all();
                    $preparers = $deployments->pluck('preparer.name')->filter()->unique()->values()->all();
                    $project->setAttribute('stage_personnel', [
                        'registration' => array_values(array_filter([$project->creator?->name])),
                        'deployment_preparation' => $preparers,
                        'deployment' => array_values(array_unique(array_merge($preparers, $foremen))),
                        'attendance' => $foremen,
                        'toolbox_talk' => array_values(array_unique(array_merge($preparers, $foremen))),
                        'service_report' => $foremen,
                        'daily_operations' => $foremen,
                        'site_acceptance' => $foremen,
                    ]);
                    // Prefer the latest active confirmed deployment; fall back
                    // to the latest completed deployment for historical review.
                    $eligible = $deployments->filter(fn ($deployment) => $deployment->confirmed_at !== null
                        && in_array($deployment->status, ['ready', 'deployed', 'completed'], true)
                    )->sortByDesc('id');
                    $toolboxDeployment = $eligible->first(fn ($deployment) => in_array($deployment->status, ['ready', 'deployed'], true)
                    ) ?? $eligible->first();

                    $project->setAttribute('toolbox_deployment_id', $toolboxDeployment?->id);
                    $project->setAttribute('toolbox_compliance', $toolboxDeployment
                        ? $scheduleService->compliance($toolboxDeployment)
                        : null);

                    $project->setAttribute('requisition_workspace', $requisitions->workspaceData($project));
                    $project->setAttribute('deployment_workspace', $deploymentController->workspaceData($project));
                    $project->unsetRelation('deployments');

                    return $project;
                }),

            'options' => [
                'job_types' => self::JOB_TYPES,

                'classifications' => self::CLASSIFICATIONS,

                'site_types' => self::SITE_TYPES,

                'client_segments' => self::CLIENT_SEGMENTS,

                'system_types' => self::SYSTEM_TYPES,

                'statuses' => collect(ProjectStatus::cases())
                    ->mapWithKeys(fn ($status) => [
                        $status->value => $status->label(),
                    ])
                    ->all(),

                'stages' => collect(ProjectStage::workflowStages())
                    ->map(fn ($stage) => [
                        'value' => $stage->value,
                        'label' => $stage->label(),
                        'roles' => $stage->responsibleRoles(),
                    ])
                    ->values()
                    ->all(),
            ],
        ]);
    }

    // CREATE
    public function store(Request $request)
    {
        $validated = $this->validateProject($request);

        DB::transaction(function () use ($request, $validated) {
            $project = new Project($validated);

            // Automatically generate project identification
            $project->project_code = $this->generateProjectCode();

            $project->project_name = $this->generateProjectName(
                $validated
            );

            // Project ownership
            $project->created_by = $request->user()->id;

            // Initial workflow
            $project->status = ProjectStatus::Planned;

            $project->current_stage =
                ProjectStage::DesignDocumentation;

            $project->progress = 0;

            $project->save();

            // Record project lifecycle
            ProjectStageLog::create([
                'project_id' => $project->id,
                'performed_by' => $request->user()->id,

                'from_stage' => ProjectStage::Registration->value,

                'to_stage' => ProjectStage::DesignDocumentation->value,

                'from_status' => null,

                'to_status' => ProjectStatus::Planned->value,

                'action' => 'registered',

                'remarks' => 'Project registered. Awaiting design documentation.',
            ]);

            // Record system activity
            ActivityLog::record(
                'create',
                'Project Management',
                "Registered project: {$project->project_code} - "
                ."{$project->project_name}."
            );
        });

        return redirect()
            ->route('planner.projects')
            ->with('success', 'Project registered successfully.');
    }

    // UPDATE
    public function update(Request $request, Project $project)
    {
        $validated = $this->validateProject($request);

        DB::transaction(function () use ($project, $validated) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $project->fill($validated);

            // Regenerate name whenever source fields change
            $project->project_name = $this->generateProjectName(
                $validated
            );

            // Existing project code remains unchanged
            $project->save();

            ActivityLog::record(
                'update',
                'Project Management',
                "Updated project: {$project->project_code} - "
                ."{$project->project_name}."
            );
        });

        return redirect()
            ->route('planner.projects')
            ->with('success', 'Project updated successfully.');
    }

    // Completion evidence is independent of the current workflow position.
    private function completedStages(Project $project): array
    {
        $completed = ['registration'];
        if ($project->design_handover_accepted) {
            $completed[] = 'design_documentation';
        }

        $bom = $project->bomItems()->active()->get();
        $requisitions = $project->submittedRequisitions()->get();
        if ($bom->isNotEmpty() && $requisitions->isNotEmpty()
            && $requisitions->every(fn ($r) => $r->status === 'allocated')) {
            $items = MaterialRequisitionItem::query()
                ->whereIn('material_requisition_id', $requisitions->pluck('id'))->get();
            $allocations = MaterialAllocation::query()
                ->whereIn('material_requisition_item_id', $items->pluck('id'))
                ->get()->groupBy('material_requisition_item_id');
            $releasedByBom = [];
            $allReleased = $items->isNotEmpty();
            foreach ($items as $item) {
                $released = '0';
                foreach ($allocations->get($item->id, []) as $allocation) {
                    $released = bcadd($released, (string) $allocation->released_quantity, 4);
                }
                if (bccomp($released, (string) $item->requested_quantity, 4) !== 0) {
                    $allReleased = false;
                }
                $key = $item->project_bom_item_id;
                $releasedByBom[$key] = bcadd($releasedByBom[$key] ?? '0', $released, 4);
            }
            if ($allReleased && $bom->every(fn ($line) => bccomp($releasedByBom[$line->id] ?? '0', (string) $line->quantity, 4) >= 0)) {
                $completed[] = 'material_requisition';
            }
        }

        $deployments = $project->deployments->whereNotIn('status', ['cancelled']);
        if ($deployments->contains(fn ($d) => $d->confirmed_at !== null
            && in_array($d->status, ['ready', 'deployed', 'completed'], true))) {
            $completed[] = 'deployment_preparation';
        }
        if ($deployments->contains(fn ($d) => in_array($d->status, ['deployed', 'completed'], true))) {
            $completed[] = 'deployment';
        }

        // Later milestones remain unverified until their operational backends exist.
        return $completed;
    }

    // DESIGN DOCUMENT REVIEW
    public function reviewDocument(Request $request, Project $project, ProjectDocument $document)
    {
        abort_unless((int) $document->project_id === (int) $project->id, 404);
        $validated = $request->validate([
            'review_status' => ['required', Rule::in(['verified', 'returned'])],
            'review_remarks' => ['nullable', 'required_if:review_status,returned', 'string', 'max:2000'],
        ]);

        DB::transaction(function () use ($request, $project, $document, $validated) {
            $project = Project::query()->lockForUpdate()->findOrFail($project->id);
            $document = $project->documents()->lockForUpdate()->findOrFail($document->id);
            abort_if($project->isCompleted(), 403);
            if (! $document->isActive() || ! in_array($document->document_type, ProjectDocument::uploadableTypes(), true)) {
                throw ValidationException::withMessages(['document' => 'Only active design documents can be reviewed.']);
            }
            if ($validated['review_status'] === 'verified' && (! Storage::disk('local')->exists($document->file_path) || ($document->document_type === 'bom' && ! $document->bomItems()->exists()))) {
                throw ValidationException::withMessages(['document' => 'The document or its BOM materials are unavailable.']);
            }
            $document->update([
                'review_status' => $validated['review_status'],
                'reviewed_by' => $request->user()->id,
                'reviewed_at' => now(),
                'review_remarks' => $validated['review_remarks'] ?? null,
            ]);
            if ($validated['review_status'] === 'returned') {
                $this->logDesignDecision($project, $request->user()->id, 'design_handover_returned', 'Document #'.$document->id.': '.$validated['review_remarks']);
            }
        });
        return back()->with('success', 'Document review saved.');
    }

    public function downloadDocument(Project $project, ProjectDocument $document)
    {
        abort_unless((int) $document->project_id === (int) $project->id, 404);
        abort_unless(Storage::disk('local')->exists($document->file_path), 404);
        return Storage::disk('local')->download($document->file_path, $document->original_name);
    }

    public function acceptDesignHandover(Request $request, Project $project)
    {
        DB::transaction(function () use ($request, $project) {
            $project = Project::query()->lockForUpdate()->findOrFail($project->id);
            if (! $project->canAcceptDesignHandover()) {
                throw ValidationException::withMessages(['handover' => 'All required design documents must be verified before acceptance.']);
            }
            foreach ($project->activeDocuments()->get() as $document) {
                if (in_array($document->document_type, ProjectDocument::uploadableTypes(), true) && ! Storage::disk('local')->exists($document->file_path)) {
                    throw ValidationException::withMessages(['handover' => 'An active design attachment is missing.']);
                }
            }
            $from = $project->current_stage;
            if ($from === ProjectStage::DesignDocumentation) {
                $project->current_stage = ProjectStage::MaterialRequisition;
                $project->save();
            }
            $this->logDesignDecision($project, $request->user()->id, 'design_handover_accepted', 'Design package verified and accepted.', $from);
        });
        return back()->with('success', 'Design handover accepted.');
    }

    private function logDesignDecision(Project $project, int $actorId, string $action, string $remarks, ?ProjectStage $from = null): void
    {
        ProjectStageLog::create([
            'project_id' => $project->id,
            'performed_by' => $actorId,
            'from_stage' => ($from ?? $project->current_stage)->value,
            'to_stage' => $project->current_stage->value,
            'from_status' => $project->status?->value,
            'to_status' => $project->status?->value,
            'action' => $action,
            'remarks' => $remarks,
        ]);
    }

    // Legacy navigation endpoint: never mutate operational lifecycle state.
    public function nextStage(Request $request, Project $project)
    {
        $validated = $request->validate([
            'expected_stage' => ['required', 'string', Rule::in(array_column(ProjectStage::cases(), 'value'))],
        ]);

        $next = ProjectStage::from($validated['expected_stage'])->next()?->value;

        return redirect()->route('planner.projects', [
            'project' => $project->id,
            'workspace' => $next ?? $validated['expected_stage'],
        ]);
    }

    // DELETE
    public function destroy(Project $project)
    {
        throw ValidationException::withMessages([
            'delete' => 'Registered projects cannot be permanently deleted. '
                .'Project cancellation will be implemented separately.',
        ]);
    }

    // PREVIEW NEXT PROJECT CODE WITHOUT RESERVING IT
    private function previewProjectCode(): string
    {
        $sequence = DB::table('project_sequences')
            ->where('id', 1)
            ->first();

        if (! $sequence) {
            throw new \RuntimeException(
                'Project sequence has not been initialized.'
            );
        }

        $nextNumber = (int) $sequence->last_number;

        do {
            $nextNumber++;

            $code = 'PRJ-'.str_pad(
                (string) $nextNumber,
                6,
                '0',
                STR_PAD_LEFT
            );
        } while (
            Project::where('project_code', $code)->exists()
        );

        return $code;
    }

    // AUTOMATIC SEQUENTIAL PROJECT CODE
    private function generateProjectCode(): string
    {
        $sequence = DB::table('project_sequences')
            ->where('id', 1)
            ->lockForUpdate()
            ->first();

        if (! $sequence) {
            throw new \RuntimeException(
                'Project sequence has not been initialized.'
            );
        }

        $nextNumber = (int) $sequence->last_number;

        do {
            $nextNumber++;

            $code = 'PRJ-'.str_pad(
                (string) $nextNumber,
                6,
                '0',
                STR_PAD_LEFT
            );
        } while (
            Project::where('project_code', $code)->exists()
        );

        DB::table('project_sequences')
            ->where('id', 1)
            ->update([
                'last_number' => $nextNumber,
            ]);

        return $code;
    }

    // AUTOMATIC PROJECT NAME
    private function generateProjectName(array $data): string
    {
        return trim($data['client_name'])
            .' - '
            .trim($data['city'])
            .', '
            .trim($data['province'])
            .' - '
            .trim($data['job_type']);
    }

    // SERVER-SIDE VALIDATION
    private function validateProject(Request $request): array
    {
        return $request->validate([
            'classification' => [
                'required',
                Rule::in(self::CLASSIFICATIONS),
            ],

            'client_name' => [
                'required',
                'string',
                'max:100',
            ],

            'city' => [
                'required',
                'string',
                'max:60',
            ],

            'province' => [
                'required',
                'string',
                'max:60',
            ],

            'job_type' => [
                'required',
                Rule::in(self::JOB_TYPES),
            ],

            'client_branch' => [
                'nullable',
                'string',
                'max:255',
            ],

            'site_address' => [
                'required',
                'string',
                'max:2000',
            ],

            'site_type' => [
                'required',
                Rule::in(self::SITE_TYPES),
            ],

            'client_segment' => [
                'required',
                Rule::in(self::CLIENT_SEGMENTS),
            ],

            'cluster' => [
                'nullable',
                'string',
                'max:255',
            ],

            // Retained structured address fields
            'street' => [
                'nullable',
                'string',
                'max:255',
            ],

            'barangay' => [
                'nullable',
                'string',
                'max:255',
            ],

            'region' => [
                'nullable',
                'string',
                'max:255',
            ],

            // GPS coordinates
            'latitude' => [
                'nullable',
                'required_with:longitude',
                'numeric',
                'between:-90,90',
            ],

            'longitude' => [
                'nullable',
                'required_with:latitude',
                'numeric',
                'between:-180,180',
            ],

            // System Specifications
            'system_type' => [
                'nullable',
                Rule::in(array_keys(self::SYSTEM_TYPES)),
            ],

            'pv_modules' => [
                'nullable',
                'string',
                'max:5000',
            ],

            'inverters' => [
                'nullable',
                'string',
                'max:5000',
            ],

            'batteries' => [
                'nullable',
                'string',
                'max:5000',
            ],

            'capacity' => [
                'nullable',
                'string',
                'max:255',
            ],

            // Schedule
            'start_date' => [
                'nullable',
                'date',
            ],

            'target_date' => [
                'nullable',
                'date',
                Rule::when(
                    $request->filled('start_date'),
                    ['after_or_equal:start_date']
                ),
            ],
        ]);
    }
}
