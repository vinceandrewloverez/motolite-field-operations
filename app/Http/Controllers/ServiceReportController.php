<?php

namespace App\Http\Controllers;

use App\Models\Deployment;
use App\Models\Project;
use App\Models\ServiceReport;
use App\Models\User;
use App\Services\ServiceReportCreationService;
use App\Services\ServiceReportProgressService;
use App\Services\ServiceReportValidationService;
use App\Services\ServiceReportWorkflowService;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

class ServiceReportController extends Controller
{
    public function __construct(
        private readonly ServiceReportCreationService $creation,
        private readonly ServiceReportValidationService $validation,
        private readonly ServiceReportWorkflowService $workflow,
        private readonly ServiceReportProgressService $progress,
    ) {}

    public function index(Request $request)
    {
        return Inertia::render('shared/service-reports', $this->workspaceData($request));
    }

    public function workspaceData(Request $request, ?int $projectId = null): array
    {
        $actor = $this->actor($request);
        $foreman = $this->creation->role($actor) === 'foreman';

        $filters = $request->validate([
            'project' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(ServiceReport::STATUSES)],
            'type' => ['nullable', Rule::in(ServiceReport::TYPES)],
            'search' => ['nullable', 'string', 'max:150'],
        ]);

        if ($projectId !== null) {
            $filters['project'] = (string) $projectId;
        }

        $visible = ServiceReport::query()
            ->when($projectId !== null, fn ($q) => $q->where('project_id', $projectId))
            ->when($foreman, fn ($q) => $q->where('foreman_id', $actor->id));

        $counts = (clone $visible)->selectRaw('status, COUNT(*) AS total')
            ->groupBy('status')->pluck('total', 'status');

        $query = (clone $visible)->with([
            'project', 'foreman:id,name', 'creator:id,name',
            'attachments' => fn ($q) => $q
                ->where('attachment_type', 'document')
                ->where('mime_type', 'application/pdf')
                ->where('disk', 'local')
                ->where('caption', 'Finalized signed Internal PDF'),
        ]);

        if (filled($filters['project'] ?? null)) {
            $project = $filters['project'];
            $query->whereHas('project', function ($q) use ($project) {
                $q->where('project_code', $project);
                if (ctype_digit($project)) {
                    $q->orWhere('id', (int) $project);
                }
            });
        }
        if (filled($filters['status'] ?? null)) {
            $query->where('status', $filters['status']);
        }
        if (filled($filters['type'] ?? null)) {
            $query->where('report_type', $filters['type']);
        }
        if (filled($filters['search'] ?? null)) {
            $search = '%'.trim($filters['search']).'%';
            $query->where(function ($q) use ($search) {
                $q->where('reference_number', 'like', $search)
                    ->orWhereHas('project', fn ($p) => $p->where('project_code', 'like', $search)
                        ->orWhere('client_name', 'like', $search));
            });
        }

        $reports = $query->latest('report_date')->latest('id')
            ->paginate(20)->withQueryString()
            ->through(fn (ServiceReport $report) => $this->summary($report));

        $deployments = Deployment::query()
            ->with(['project', 'foreman:id,name'])
            ->when($projectId !== null, fn ($q) => $q->where('project_id', $projectId))
            ->whereIn('status', ['ready', 'deployed', 'completed'])
            ->when($foreman, fn ($q) => $q->where('foreman_id', $actor->id))
            ->latest('deployment_date')->get();

        $projects = Project::query()->when($projectId !== null, fn ($q) => $q->whereKey($projectId))->when($foreman, function ($q) use ($deployments, $visible) {
            $q->where(function ($q) use ($deployments, $visible) {
                $q->whereIn('id', $deployments->pluck('project_id'))
                    ->orWhereIn('id', (clone $visible)->select('project_id'));
            });
        })->orderBy('project_code')->get();

        return [
            'role' => $this->creation->role($actor),
            'operator' => ['id' => $actor->id, 'name' => $actor->name],
            'today' => now('Asia/Manila')->toDateString(),
            'filters' => $filters,
            'reports' => $reports,
            'counts' => [
                'total' => (int) $counts->sum(),
                'draft' => (int) ($counts['draft'] ?? 0),
                'submitted' => (int) ($counts['submitted'] ?? 0),
                'returned' => (int) ($counts['returned'] ?? 0),
                'approved' => (int) ($counts['approved'] ?? 0),
            ],
            'projects' => $projects->map(fn ($p) => [
                'id' => $p->id,
                'project_code' => $p->project_code,
                'project_name' => $p->project_name,
                'client_name' => $p->client_name,
                'job_type' => $p->job_type,
            ])->values(),
            'deployments' => $deployments->map(fn ($d) => [
                'id' => $d->id,
                'project_id' => $d->project_id,
                'deployment_code' => $d->deployment_code,
                'foreman_name' => $d->foreman?->name,
                'status' => $d->status,
                'working_dates' => $d->hasConfirmedWorkingSchedule()
                    ? $d->scheduledWorkingDates() : [],
            ])->values(),
        ];
    }

    public function store(Request $request)
    {
        $actor = $this->actor($request);
        $data = $request->validate([
            'project_id' => ['required', 'integer', 'min:1'],
            'deployment_id' => ['nullable', 'integer', 'min:1'],
            'report_date' => ['required', 'date_format:Y-m-d'],
            'report_type' => ['nullable', Rule::in(ServiceReport::TYPES)],
        ]);

        $report = $this->creation->start(
            $actor, (int) $data['project_id'], $data['report_date'],
            $data['report_type'] ?? ServiceReport::TYPE_DAILY,
            isset($data['deployment_id']) ? (int) $data['deployment_id'] : null,
        );

        if ($request->boolean('embedded') && $this->creation->role($actor) === 'project_planner') {
            return redirect()->route('planner.projects', ['project' => $report->project_id, 'workspace' => 'service_report', 'report' => $report->id]);
        }
        return redirect()->route('service-reports.show', $report);
    }

    public function show(Request $request, ServiceReport $serviceReport)
    {
        return Inertia::render('shared/service-report-form', $this->formData($request, $serviceReport));
    }

    public function formData(Request $request, ServiceReport $serviceReport, ?int $projectId = null): array
    {
        $actor = $this->actor($request);
        $this->creation->authorizeView($actor, $serviceReport);
        abort_if($projectId !== null && (int) $serviceReport->project_id !== $projectId, 404);

        $serviceReport->load(['project', 'activities', 'creator:id,name', 'foreman:id,name', 'reviewer:id,name']);
        $revision = (int) $serviceReport->revision;
        $attachments = $serviceReport->attachments()
            ->where(fn ($q) => $q->where('attachment_type', '!=', 'signature')
                ->orWhere('revision', $revision))
            ->get();

        $history = $serviceReport->reviewLogs()->with('actor:id,name')->get()
            ->map(fn ($log) => [
                'id' => $log->id,
                'revision' => $log->revision,
                'action' => $log->action,
                'from_status' => $log->from_status,
                'to_status' => $log->to_status,
                'remarks' => $log->remarks,
                'actor_name' => $log->actor?->name,
                'occurred_at' => $log->occurred_at?->toIso8601String(),
                'has_snapshot' => $log->hasSnapshot(),
            ]);

        $fields = Arr::only($serviceReport->toArray(), $serviceReport->getFillable());
        foreach (['start_time', 'end_time'] as $field) {
            $fields[$field] = filled($fields[$field] ?? null)
                ? substr((string) $fields[$field], 0, 5) : null;
        }

        $progress = $this->progress->forReport($serviceReport);

        return [
            'role' => $this->creation->role($actor),
            'operator' => ['id' => $actor->id, 'name' => $actor->name],
            'report' => array_merge($this->summary($serviceReport), $fields, [
                'project_snapshot' => $serviceReport->project_snapshot ?? [],
                'crew_snapshot' => $serviceReport->crew_snapshot ?? [],
                'activities' => $serviceReport->activities->map(fn ($a) => [
                    ...$a->only(['id', 'activity_name', 'description', 'unit', 'accomplishment', 'remarks', 'sort_order']),
                    'quantity' => $a->formattedQuantity(),
                ])->values(),
                'attachments' => $attachments->map(fn ($a) => ServiceReportAttachmentController::present($a, $serviceReport, $actor))->values(),
                'history' => $history->values(),
                'reviewed_by_name' => $serviceReport->reviewer?->name,
                'review_note' => $serviceReport->review_note,
                'submitted_at' => $serviceReport->submitted_at?->toIso8601String(),
                'approved_at' => $serviceReport->approved_at?->toIso8601String(),
            ]),
            'catalogs' => $this->validation->catalogs(),
            'progress' => $progress,
            'requirements' => [
                'activities' => $serviceReport->requiresActivities(),
                'technical_checks' => $serviceReport->allowsTechnicalChecks(),
                'technical_required' => $serviceReport->requiresTechnicalChecks(),
                'progress_eligible' => $serviceReport->isProgressEligibleJob(),
                'progress_configured' => true,
                'progress_visible' => $progress['visible'],
            ],
            'permissions' => [
                'edit' => $serviceReport->isEditable(),
                'submit' => $serviceReport->isEditable(),
                'review' => $this->creation->role($actor) === 'project_planner' && $serviceReport->isAwaitingReview(),
                'reopen' => $serviceReport->isAwaitingReview() && in_array((int) $actor->id, [(int) $serviceReport->created_by, (int) $serviceReport->foreman_id], true),
            ],
        ];
    }

    public function update(Request $request, ServiceReport $serviceReport)
    {
        $data = $request->validate(['revision' => ['required', 'integer', 'min:1']]);
        $this->workflow->saveDraft($this->actor($request), $serviceReport->id, (int) $data['revision'], $request->except('revision'));

        return redirect()->back()->with('success', 'Draft saved.');
    }

    public function submit(Request $request, ServiceReport $serviceReport)
    {
        $data = $request->validate(['revision' => ['required', 'integer', 'min:1']]);
        // Progress is verified from the database within the workflow
        // transaction, not from browser-supplied completion flags.
        $this->workflow->submit(
            $this->actor($request), $serviceReport->id, (int) $data['revision'],
            fn (ServiceReport $report) => $this->progress->verifyForSubmission($report),
        );

        return redirect()->back()->with('success', 'Report submitted for PM review.');
    }

    public function saveProgress(Request $request, ServiceReport $serviceReport)
    {
        $actor = $this->actor($request);
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'progress' => ['present', 'array', 'max:200'],
        ]);

        $this->progress->save($actor, $serviceReport->id, (int) $data['revision'], $data['progress']);

        return redirect()->back()->with('success', 'Activity progress saved.');
    }

    public function gantt(Request $request, int $project)
    {
        return response()->json($this->progress->chartForProject($this->actor($request), $project))
            ->header('Cache-Control', 'private, no-store');
    }

    public function savePlan(Request $request, int $project)
    {
        $actor = $this->actor($request);
        $data = $request->validate(['activities' => ['present', 'array', 'max:200']]);
        $this->progress->savePlan($actor, $project, $data['activities']);

        return redirect()->back()->with('success', 'Project activity plan saved.');
    }

    public function returnForRevision(Request $request, ServiceReport $serviceReport)
    {
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'withdraw' => ['sometimes', 'boolean'],
            'reason' => ['nullable', 'string', 'max:10000'],
        ]);
        $withdraw = (bool) ($data['withdraw'] ?? false);
        $this->workflow->returnForRevision(
            $this->actor($request), $serviceReport->id, (int) $data['revision'],
            $withdraw ? 'Reopened by report owner for editing.' : ($data['reason'] ?? ''),
            $withdraw,
        );

        return redirect()->back()->with('success', $withdraw ? 'Report reopened for editing.' : 'Report returned for correction.');
    }

    public function approve(Request $request, ServiceReport $serviceReport)
    {
        $data = $request->validate([
            'revision' => ['required', 'integer', 'min:1'],
            'note' => ['nullable', 'string', 'max:10000'],
        ]);
        $this->workflow->approve($this->actor($request), $serviceReport->id, (int) $data['revision'], $data['note'] ?? null);

        return redirect()->back()->with('success', 'Report approved.');
    }

    private function actor(Request $request): User
    {
        $actor = $request->user();
        abort_unless($actor instanceof User, 403);
        $this->creation->authorizeRole($actor);

        return $actor;
    }

    private function summary(ServiceReport $report): array
    {
        $project = $report->project_snapshot ?? [];

        return [
            'id' => $report->id,
            'reference_number' => $report->reference_number,
            'project_id' => $report->project_id,
            'deployment_id' => $report->deployment_id,
            'created_by' => $report->created_by,
            'foreman_id' => $report->foreman_id,
            'project_code' => $project['project_code'] ?? $report->project?->project_code,
            'project_name' => $project['project_name'] ?? $report->project?->project_name,
            'client_name' => $project['client_name'] ?? $report->project?->client_name,
            'job_type' => $report->recordedJobType(),
            'foreman_name' => $project['foreman_name'] ?? $report->foreman?->name,
            'creator_name' => $report->creator?->name,
            'report_type' => $report->report_type,
            'report_title' => $report->reportTitle(),
            'report_date' => $report->report_date?->format('Y-m-d'),
            'sequence' => $report->sequence,
            'revision' => $report->revision,
            'status' => $report->status,
            'status_label' => $report->statusLabel(),
            'overall_outcome' => $report->overall_outcome,
            'show_url' => route('service-reports.show', $report),
            'signed_pdf' => $this->directorySignedPdf($report),
        ];
    }

    /** Directory links point to the stored signed internal PDF, never a new render. */
    private function directorySignedPdf(ServiceReport $report): ?array
    {
        if (! in_array($report->status, ['submitted', 'approved'], true)
            || ! $report->relationLoaded('attachments')) {
            return null;
        }

        $file = $report->attachments->first(fn ($item) =>
            (int) $item->revision === (int) $report->revision
            && $item->attachment_type === 'document'
            && $item->mime_type === 'application/pdf'
            && $item->disk === 'local'
            && $item->caption === 'Finalized signed Internal PDF'
            && str_starts_with((string) $item->file_path, 'service-reports/'.$report->id.'/signed-pdfs/')
            && $item->fileExists()
        );

        if (! $file) {
            return null;
        }

        return [
            'preview_url' => route('service-reports.attachments.show', [$report, $file->id]),
            'download_url' => route('service-reports.attachments.download', [$report, $file->id]),
        ];
    }
}
