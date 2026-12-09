<?php

namespace App\Http\Controllers\Planner;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Project;
use App\Models\ProjectStageLog;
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
    public function index()
    {
        return Inertia::render('planner/projects', [
            'next_project_code' => $this->previewProjectCode(),
            'projects' => Project::with([
                'creator:id,name',
                'documents' => function ($query) {
                    $query->active()->withCount('bomItems');
                },
            ])
                ->withCount('documents')
                ->latest()
                ->get()
                ->map(function (Project $project) {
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

                'stages' => collect(ProjectStage::cases())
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

                'from_stage' =>
                    ProjectStage::Registration->value,

                'to_stage' =>
                    ProjectStage::DesignDocumentation->value,

                'from_status' => null,

                'to_status' =>
                    ProjectStatus::Planned->value,

                'action' => 'registered',

                'remarks' =>
                    'Project registered. Awaiting design documentation.',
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

    // DELETE
    public function destroy(Project $project)
    {
        throw ValidationException::withMessages([
            'delete' =>
                'Registered projects cannot be permanently deleted. '
                .'Project cancellation will be implemented separately.',
        ]);
    }

    // PREVIEW NEXT PROJECT CODE WITHOUT RESERVING IT
    private function previewProjectCode(): string
    {
        $sequence = DB::table('project_sequences')
            ->where('id', 1)
            ->first();

        if (!$sequence) {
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

        if (!$sequence) {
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
