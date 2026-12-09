<?php

namespace App\Http\Controllers\Planner;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use App\Http\Controllers\Controller;
use App\Models\Deployment;
use App\Models\Project;
use App\Models\ProjectStageLog;
use App\Models\User;
use App\Models\Worker;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class DeploymentController extends Controller
{
    public function index(Project $project)
    {
        return Inertia::render(
            'planner/deployments/index',
            [
                'project' => $project,

                'deployments' => $project
                    ->deployments()
                    ->with([
                        'foreman:id,name',
                        'preparer:id,name',
                        'workers',
                    ])
                    ->latest()
                    ->get(),

                'foremen' => User::query()
                    ->where('role', 'foreman')
                    ->orderBy('name')
                    ->get(['id', 'name']),

                'workers' => Worker::active()
                    ->orderBy('last_name')
                    ->orderBy('first_name')
                    ->get(),

                'permissions' => [
                    'can_prepare' =>
                        $project->canPrepareDeployment(),
                ],
            ]
        );
    }

    public function store(
        Request $request,
        Project $project
    ) {
        $validated = $this->validateDeployment($request);

        DB::transaction(function () use (
            $request,
            $project,
            $validated
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $this->ensureEligible($project);

            if ($project->activeDeployments()->exists()) {
                $this->fail(
                    'An active deployment already exists.'
                );
            }

            $deployment = new Deployment([
                ...$this->deploymentFields($validated),

                'deployment_code' => 'DEP-'.Str::ulid(),

                'project_id' => $project->id,

                'prepared_by' => $request->user()->id,
            ]);

            $deployment->status = 'draft';
            $deployment->save();

            $deployment->update([
                'deployment_code' => sprintf(
                    'DEP-%06d',
                    $deployment->id
                ),
            ]);

            $this->syncWorkers(
                $deployment,
                $validated['worker_ids'] ?? [],
                $request->user()->id
            );
        });

        return back()->with(
            'success',
            'Deployment preparation saved.'
        );
    }

    public function update(
        Request $request,
        Project $project,
        Deployment $deployment
    ) {
        $validated = $this->validateDeployment($request);

        DB::transaction(function () use (
            $request,
            $project,
            $deployment,
            $validated
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $deployment = $project->deployments()
                ->lockForUpdate()
                ->findOrFail($deployment->id);

            $this->ensureEligible($project);

            if (!$deployment->isDraft()) {
                $this->fail(
                    'Only draft deployments can be edited.'
                );
            }

            $deployment->update(
                $this->deploymentFields($validated)
            );

            $this->syncWorkers(
                $deployment,
                $validated['worker_ids'] ?? [],
                $request->user()->id
            );
        });

        return back()->with(
            'success',
            'Deployment preparation updated.'
        );
    }

    public function confirm(
        Request $request,
        Project $project,
        Deployment $deployment
    ) {
        $request->validate([
            'confirmed' => ['required', 'accepted'],
        ]);

        DB::transaction(function () use (
            $request,
            $project,
            $deployment
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $deployment = $project->deployments()
                ->lockForUpdate()
                ->findOrFail($deployment->id);

            $this->ensureEligible($project);

            if (!$deployment->isDraft()) {
                $this->fail(
                    'This deployment is no longer a draft.'
                );
            }

            if (!$deployment->hasCompleteSchedule()) {
                $this->fail(
                    'Complete the deployment schedule first.'
                );
            }

            $foreman = User::query()
                ->where('role', 'foreman')
                ->lockForUpdate()
                ->find($deployment->foreman_id);

            if (!$foreman) {
                $this->fail(
                    'Assign a valid Foreman first.'
                );
            }

            $workerIds = $deployment->workers()
                ->pluck('workers.id')
                ->all();

            $workers = Worker::query()
                ->whereIn('id', $workerIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if (
                $workers->isEmpty() ||
                $workers->contains(
                    fn ($worker) => !$worker->is_active
                )
            ) {
                $this->fail(
                    'Assign active workers before confirmation.'
                );
            }

            if (!$deployment->hasCompleteRequirements()) {
                $this->fail(
                    'Complete all deployment requirements.'
                );
            }

            $this->ensureNoScheduleConflict(
                $deployment,
                $workerIds
            );

            $deployment->status = 'ready';
            $deployment->confirmed_at = now();
            $deployment->save();

            $previousStage = $project->current_stage;
            $previousStatus = $project->status;

            $project->current_stage =
                ProjectStage::Deployment;

            $project->status =
                ProjectStatus::Mobilizing;

            $project->save();

            ProjectStageLog::create([
                'project_id' => $project->id,

                'performed_by' => $request->user()->id,

                'from_stage' => $previousStage->value,

                'to_stage' =>
                    ProjectStage::Deployment->value,

                'from_status' => $previousStatus->value,

                'to_status' =>
                    ProjectStatus::Mobilizing->value,

                'action' => 'advanced',

                'remarks' =>
                    'Deployment preparation confirmed. '
                    .'Personnel and schedule finalized.',
            ]);
        }, 3);

        return back()->with(
            'success',
            'Deployment preparation confirmed.'
        );
    }

    private function validateDeployment(
        Request $request
    ): array {
        return $request->validate([
            'foreman_id' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')
                    ->where('role', 'foreman'),
            ],

            'deployment_date' => [
                'nullable',
                'date_format:Y-m-d',
            ],

            'target_completion_date' => [
                'nullable',
                'date_format:Y-m-d',
                Rule::when(
                    $request->filled('deployment_date'),
                    ['after_or_equal:deployment_date']
                ),
            ],

            'call_time' => [
                'nullable',
                'date_format:H:i',
            ],

            'assembly_point' => [
                'nullable',
                'string',
                'max:255',
            ],

            'tools_ready' => [
                'required',
                'boolean',
            ],

            'transport_ready' => [
                'required',
                'boolean',
            ],

            'site_access_confirmed' => [
                'required',
                'boolean',
            ],

            'instructions' => [
                'nullable',
                'string',
                'max:5000',
            ],

            'worker_ids' => [
                'present',
                'array',
            ],

            'worker_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('workers', 'id')
                    ->where('is_active', true),
            ],
        ]);
    }

    private function deploymentFields(
        array $validated
    ): array {
        unset($validated['worker_ids']);

        return $validated;
    }

    private function syncWorkers(
        Deployment $deployment,
        array $workerIds,
        int $actorId
    ): void {
        $workers = Worker::query()
            ->whereIn('id', $workerIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();

        if (
            $workers->count() !== count($workerIds) ||
            $workers->contains(
                fn ($worker) => !$worker->is_active
            )
        ) {
            $this->fail(
                'One or more workers are unavailable.'
            );
        }

        $existingIds = $deployment->workers()
            ->pluck('workers.id')
            ->all();

        $deployment->workers()->detach(
            array_diff($existingIds, $workerIds)
        );

        $newAssignments = [];

        foreach (
            array_diff($workerIds, $existingIds) as $workerId
        ) {
            $newAssignments[$workerId] = [
                'assigned_by' => $actorId,
                'assigned_at' => now(),
            ];
        }

        if ($newAssignments !== []) {
            $deployment->workers()
                ->attach($newAssignments);
        }
    }

    private function ensureNoScheduleConflict(
        Deployment $deployment,
        array $workerIds
    ): void {
        $conflicts = Deployment::query()
            ->where('id', '!=', $deployment->id)
            ->whereIn('status', [
                'ready',
                'deployed',
            ])
            ->whereDate(
                'deployment_date',
                '<=',
                $deployment->target_completion_date
            )
            ->whereDate(
                'target_completion_date',
                '>=',
                $deployment->deployment_date
            );

        if (
            (clone $conflicts)
                ->where(
                    'foreman_id',
                    $deployment->foreman_id
                )
                ->exists()
        ) {
            $this->fail(
                'The assigned Foreman has a conflicting deployment.'
            );
        }

        if (
            (clone $conflicts)
                ->whereHas(
                    'workers',
                    fn ($query) => $query->whereIn(
                        'workers.id',
                        $workerIds
                    )
                )
                ->exists()
        ) {
            $this->fail(
                'One or more workers have conflicting deployments.'
            );
        }
    }

    private function ensureEligible(
        Project $project
    ): void {
        if (!$project->canPrepareDeployment()) {
            $this->fail(
                'This project is not eligible for deployment preparation.'
            );
        }
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages([
            'deployment' => $message,
        ]);
    }
}