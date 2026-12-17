<?php

namespace App\Http\Controllers;

use App\Models\Deployment;
use App\Models\ToolboxTalk;
use App\Models\ToolboxTalkAttendance;
use App\Models\User;
use App\Services\ToolboxTalkScheduleService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ToolboxTalkController extends Controller
{
    public function __construct(
        private ToolboxTalkScheduleService $scheduleService
    ) {}

    // ==========================================
    // SHARED WORKSPACE
    // ==========================================

    public function index(Request $request)
    {
        return Inertia::render('shared/toolbox-talk', $this->workspaceData($request));
    }

    public function workspaceData(Request $request, ?int $projectId = null, ?int $deploymentId = null): array
    {
        $user = $request->user();

        $this->ensureAuthorizedRole($user);

        $deployments = Deployment::query()
            ->with(['project', 'foreman', 'workers'])
            ->when($projectId !== null, fn ($query) => $query->where('project_id', $projectId))
            ->whereIn('status', [
                'ready',
                'deployed',
                'completed',
            ])
            ->when(
                $this->role($user) === 'foreman',
                fn ($query) => $query->where(
                    'foreman_id',
                    $user->id
                )
            )
            ->latest()
            ->get();

        $requestedId = $deploymentId ?? $request->integer('deployment');

        $selected = $requestedId
            ? $deployments->firstWhere('id', $requestedId)
            : $deployments->first();

        if ($requestedId && ! $selected) {
            abort(404);
        }

        $generalTalks = ToolboxTalk::query()
            ->where('category', 'general')
            ->when(
                $this->role($user) === 'foreman',
                fn ($query) => $query->where(
                    'created_by',
                    $user->id
                )
            )
            ->with([
                'creator:id,name',
                'conductor:id,name',
            ])
            ->latest('briefing_date')
            ->get();

        return [
            'role' => $this->role($user),

            'operator' => [
                'id' => $user->id,
                'name' => $user->name,
            ],

            'deployments' => $deployments->map(
                fn ($deployment) => [
                    'id' => $deployment->id,
                    'deployment_code' => $deployment->deployment_code,
                    'project_id' => $deployment->project_id,
                    'project_code' => $deployment->project?->project_code,
                    'project_name' => $deployment->project?->project_name,
                    'foreman_name' => $deployment->foreman?->name,
                    'status' => $deployment->status,
                ]
            )->values(),

            'workspace' => $selected
                ? $this->scheduleService->workspace(
                    $selected
                )
                : null,

            'general_talks' => $projectId === null ? $generalTalks : [],

            'today' => $this->scheduleService->today(),
        ];
    }

    // ==========================================
    // START OR RESUME SITE TOOLBOX
    // ==========================================

    public function start(
        Request $request,
        Deployment $deployment
    ) {
        $user = $request->user();

        $this->ensureDeploymentAccess(
            $user,
            $deployment
        );

        $validated = $request->validate([
            'briefing_date' => [
                'required',
                'date_format:Y-m-d',
            ],
        ]);

        $date = $validated['briefing_date'];

        $talk = DB::transaction(function () use (
            $deployment,
            $user,
            $date
        ) {
            $deployment = Deployment::query()
                ->lockForUpdate()
                ->findOrFail($deployment->id);

            $this->ensureDeploymentAccess(
                $user,
                $deployment
            );

            $existing = $this->scheduleService
                ->findBriefing($deployment, $date);

            if ($existing?->isSubmitted()) {
                return $existing;
            }

            $this->scheduleService->validateSiteDate(
                $deployment,
                $date
            );

            if ($existing) {
                return $existing;
            }

            $deployment->load([
                'project',
                'workers',
            ]);

            $talk = ToolboxTalk::create([
                'reference_number' => 'TT-'.Str::ulid(),

                'category' => 'site',

                'project_id' => $deployment->project_id,

                'deployment_id' => $deployment->id,

                'created_by' => $user->id,

                'foreman_id' => $deployment->foreman_id,

                'briefing_date' => $date,

                'location' => $deployment->project?->site_address,

                'site_type' => $deployment->project?->site_type,

                'latitude' => $deployment->project?->latitude,

                'longitude' => $deployment->project?->longitude,

                'status' => 'draft',
            ]);

            $this->assignReferenceNumber($talk);

            // Preserve the assigned roster as a snapshot.
            foreach ($deployment->workers as $worker) {
                $talk->attendances()->create([
                    'worker_id' => $worker->id,

                    'participant_type' => 'worker',

                    'participant_name' => $worker->full_name
                        ?: trim(
                            $worker->first_name.' '.
                            $worker->last_name
                        ),

                    'position' => $worker->position,

                    'attendance_status' => 'unmarked',

                    'briefing_acknowledged' => false,

                    'recorded_by' => $user->id,
                ]);
            }

            return $talk;
        }, 3);

        if ($request->boolean('embedded') && $this->role($user) === 'project_planner') {
            return redirect()->route('planner.projects', ['project' => $deployment->project_id, 'workspace' => 'toolbox_talk', 'talk' => $talk->id]);
        }

        return redirect()->route('toolbox-talk.show', $talk);
    }

    // ==========================================
    // GENERAL TOOLBOX
    // ==========================================

    public function createGeneral(Request $request)
    {
        $user = $request->user();

        $this->ensureAuthorizedRole($user);

        $validated = $request->validate([
            'briefing_date' => [
                'required',
                'date_format:Y-m-d',
            ],

            'location' => [
                'nullable',
                'string',
                'max:500',
            ],
        ]);

        if (
            $validated['briefing_date']
            > $this->scheduleService->today()
        ) {
            $this->fail(
                'briefing_date',
                'Future briefings cannot be filed yet.'
            );
        }

        $talk = DB::transaction(function () use (
            $validated,
            $user
        ) {
            $talk = ToolboxTalk::create([
                'reference_number' => 'TT-'.Str::ulid(),

                'category' => 'general',

                'project_id' => null,

                'deployment_id' => null,

                'created_by' => $user->id,

                'briefing_date' => $validated['briefing_date'],

                'location' => $validated['location'] ?? null,

                'status' => 'draft',
            ]);

            $this->assignReferenceNumber($talk);

            return $talk;
        });

        return redirect()->route(
            'toolbox-talk.show',
            $talk
        );
    }

    // ==========================================
    // VIEW OR EDIT BRIEFING
    // ==========================================

    public function show(
        Request $request,
        ToolboxTalk $toolboxTalk
    ) {
        return Inertia::render('shared/toolbox-talk-form', $this->formData($request, $toolboxTalk));
    }

    public function formData(Request $request, ToolboxTalk $toolboxTalk, ?int $projectId = null): array
    {
        $user = $request->user();
        $this->ensureTalkAccess($user, $toolboxTalk);
        abort_if($projectId !== null && (int) $toolboxTalk->project_id !== $projectId, 404);

        $toolboxTalk->load([
            'project',
            'deployment',
            'foreman:id,name',
            'creator:id,name',
            'conductor:id,name',
            'reviewer:id,name',
            'attendances',
            'attachments',
        ]);

        return [
                'talk' => $toolboxTalk,
                'ppe_items' => ToolboxTalk::PPE_ITEMS,
                'permit_items' => ToolboxTalk::PERMIT_ITEMS,
                'ppe_summary' => $toolboxTalk->ppeSummary(),

                'role' => $this->role($user),

                'operator' => [
                    'id' => $user->id,
                    'name' => $user->name,
                ],

                'read_only' => ! $toolboxTalk->isEditable(),

                'display_status' => $toolboxTalk->displayStatus(),

                'attendance_summary' => $toolboxTalk->attendanceSummary(),

                'requires_late_reason' => ! $toolboxTalk->isSubmitted()
                    && $this->scheduleService
                        ->requiresLateReason(
                            $toolboxTalk->briefing_date
                                ->format('Y-m-d')
                        ),

                'conductors' => User::query()
                    ->whereIn('role', [
                        'project_planner',
                        'foreman',
                    ])
                    ->when(
                        $this->role($user) === 'foreman',
                        fn ($query) => $query->where(
                            'id',
                            $user->id
                        )
                    )
                    ->orderBy('name')
                    ->get(['id', 'name']),
        ];
    }

    // ==========================================
    // SAVE DRAFT
    // ==========================================

    public function update(
        Request $request,
        ToolboxTalk $toolboxTalk
    ) {
        $user = $request->user();

        $this->ensureTalkAccess(
            $user,
            $toolboxTalk
        );

        $validated = $this->validateDraft($request);

        DB::transaction(function () use (
            $toolboxTalk,
            $validated,
            $user
        ) {
            $talk = ToolboxTalk::query()
                ->lockForUpdate()
                ->findOrFail($toolboxTalk->id);

            $this->ensureTalkAccess($user, $talk);

            $this->ensureEditable($talk);

            $this->validateTalkDate($talk);

            $this->ensureConductorAccess(
                $user,
                $validated['conducted_by'] ?? null
            );

            $attendance = $validated['attendances']
                ?? null;

            unset($validated['attendances']);

            $ppe = $validated['ppe_assessment'] ?? null;
            unset($validated['ppe_assessment']);
            $talk->update($validated);

            if ($attendance !== null) {
                $this->saveAttendance(
                    $talk,
                    $attendance,
                    $user
                );
            }
            if ($ppe !== null) {
                $talk->update(['ppe_assessment' => $this->mergePpe($talk, $ppe)]);
            }
        });

        return back()->with(
            'success',
            'Toolbox Talk draft saved.'
        );
    }

    // ==========================================
    // SUBMIT TOOLBOX TALK
    // ==========================================

    public function submit(
        Request $request,
        ToolboxTalk $toolboxTalk
    ) {
        $user = $request->user();

        $this->ensureTalkAccess(
            $user,
            $toolboxTalk
        );

        $validated = $request->validate([
            'confirmed' => [
                'required',
                'accepted',
            ],

            'late_reason' => [
                'nullable',
                'string',
                'max:5000',
            ],
        ]);

        DB::transaction(function () use (
            $toolboxTalk,
            $validated,
            $user
        ) {
            $talk = ToolboxTalk::query()
                ->lockForUpdate()
                ->findOrFail($toolboxTalk->id);

            $this->ensureTalkAccess($user, $talk);

            $this->ensureEditable($talk);

            $this->validateTalkDate($talk);

            $date = $talk->briefing_date
                ->format('Y-m-d');

            $this->scheduleService->validateLateReason(
                $date,
                $validated['late_reason']
                    ?? $talk->late_reason
            );

            $this->validateSubmission($talk);

            $talk->forceFill([
                'status' => 'submitted',

                'is_late' => $this->scheduleService
                    ->requiresLateReason($date),

                'late_reason' => $this->scheduleService
                    ->requiresLateReason($date)
                    ? (
                        $validated['late_reason']
                        ?? $talk->late_reason
                    )
                    : null,

                'signed_at' => now(),

                'submitted_at' => now(),
            ])->save();
        }, 3);

        if ($request->boolean('embedded') && $this->role($user) === 'project_planner' && $toolboxTalk->project_id) {
            return redirect()->route('planner.projects', ['project' => $toolboxTalk->project_id, 'workspace' => 'toolbox_talk', 'talk' => $toolboxTalk->id])->with('success', 'Toolbox Talk submitted successfully.');
        }

        return redirect()
            ->route('toolbox-talk.index')
            ->with(
                'success',
                'Toolbox Talk submitted successfully.'
            );
    }

    // ==========================================
    // DRAFT VALIDATION
    // ==========================================

    private function validateDraft(
        Request $request
    ): array {
        return $request->validate([
            'conducted_by' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('users', 'id')
                    ->whereIn('role', [
                        'project_planner',
                        'foreman',
                    ]),
            ],

            'start_time' => [
                'sometimes',
                'nullable',
                'date_format:H:i',
            ],

            'end_time' => [
                'sometimes',
                'nullable',
                'date_format:H:i',
            ],

            'location' => [
                'sometimes',
                'nullable',
                'string',
                'max:500',
            ],

            'work_phase' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],

            'site_type' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],

            'latitude' => [
                'sometimes',
                'nullable',
                'numeric',
                'between:-90,90',
            ],

            'longitude' => [
                'sometimes',
                'nullable',
                'numeric',
                'between:-180,180',
            ],

            'safety_topics' => [
                'sometimes',
                'array',
                'max:100',
            ],

            'safety_topics.*' => [
                'required',
                'string',
                'distinct',
                'max:500',
            ],

            'other_topic' => [
                'sometimes',
                'nullable',
                'string',
                'max:500',
            ],

            'key_points' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'work_scope' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'lessons_learned' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'hazards' => [
                'sometimes',
                'array',
                'max:100',
            ],

            'hazards.*' => [
                'required',
                'array:hazard,control',
            ],

            'hazards.*.hazard' => [
                'required',
                'string',
                'max:500',
            ],

            'hazards.*.control' => [
                'nullable',
                'string',
                'max:5000',
            ],

            'additional_controls' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'ppe_assessment' => [
                'sometimes',
                'array',
                'max:11000',
            ],

            'ppe_assessment.*' => [
                'required',
                'array:item,status,attendance_id,corrective_action,resolved',
            ],

            'ppe_assessment.*.attendance_id' => ['nullable', 'integer', 'min:1'],
            'ppe_assessment.*.corrective_action' => ['nullable', 'string', 'max:5000'],
            'ppe_assessment.*.resolved' => ['sometimes', 'boolean'],
            'ppe_assessment.*.item' => [
                'required',
                'string',
                'max:255',
            ],

            'ppe_assessment.*.status' => [
                'required',
                Rule::in([
                    'compliant',
                    'non_compliant',
                    'not_applicable',
                    'unmarked',
                ]),
            ],

            'work_permits' => [
                'sometimes',
                'array',
                'max:100',
            ],

            'work_permits.*' => [
                'required',
                'array:permit,status,reference_number',
            ],

            'work_permits.*.reference_number' => ['nullable', 'string', 'max:255'],
            'work_permits.*.permit' => [
                'required',
                'string',
                'max:255',
            ],

            'work_permits.*.status' => [
                'required',
                Rule::in([
                    'available',
                    'missing',
                    'not_applicable',
                    'unmarked',
                ]),
            ],

            'nearest_hospital' => [
                'sometimes',
                'nullable',
                'string',
                'max:255',
            ],

            'hospital_contact' => [
                'sometimes',
                'nullable',
                'string',
                'max:100',
            ],

            'emergency_contacts' => [
                'sometimes',
                'array',
                'max:50',
            ],

            'emergency_contacts.*' => [
                'required',
                'array:name,contact',
            ],

            'emergency_contacts.*.name' => [
                'required',
                'string',
                'max:255',
            ],

            'emergency_contacts.*.contact' => [
                'required',
                'string',
                'max:100',
            ],

            'observations' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'near_misses' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'follow_up_actions' => [
                'sometimes',
                'nullable',
                'string',
                'max:10000',
            ],

            'late_reason' => [
                'sometimes',
                'nullable',
                'string',
                'max:5000',
            ],

            'attendances' => [
                'sometimes',
                'array',
                'max:1000',
            ],

            'attendances.*.id' => [
                'nullable',
                'integer',
                'distinct',
            ],

            'attendances.*.participant_type' => [
                'required',
                Rule::in([
                    'worker',
                    'visitor',
                    'additional',
                ]),
            ],

            'attendances.*.participant_name' => [
                'nullable',
                'string',
                'max:255',
            ],

            'attendances.*.position' => [
                'nullable',
                'string',
                'max:150',
            ],

            'attendances.*.company' => [
                'nullable',
                'string',
                'max:255',
            ],

            'attendances.*.attendance_status' => [
                'required',
                Rule::in(
                    ToolboxTalkAttendance::ATTENDANCE_STATUSES
                ),
            ],

            'attendances.*.arrival_time' => [
                'nullable',
                'date_format:H:i',
            ],

            'attendances.*.departure_time' => [
                'nullable',
                'date_format:H:i',
            ],

            'attendances.*.remarks' => [
                'nullable',
                'string',
                'max:5000',
            ],

            'attendances.*.briefing_acknowledged' => [
                'required',
                'boolean',
            ],
        ]);
    }

    // ==========================================
    // SAVE ATTENDANCE
    // ==========================================

    private function saveAttendance(
        ToolboxTalk $talk,
        array $records,
        User $user
    ): void {
        foreach ($records as $data) {
            $existing = ! empty($data['id'])
                ? $talk->attendances()
                    ->findOrFail($data['id'])
                : null;

            if (
                ! $existing
                && $data['participant_type'] === 'worker'
            ) {
                $this->fail(
                    'attendances',
                    'Assigned workers must use their existing attendance records.'
                );
            }

            if (
                $existing
                && $existing->participant_type
                    !== $data['participant_type']
            ) {
                $this->fail(
                    'attendances',
                    'Participant type cannot be changed.'
                );
            }

            $acknowledged =
                $data['briefing_acknowledged']
                && in_array(
                    $data['attendance_status'],
                    ['present', 'late'],
                    true
                );

            $fields = [
                'attendance_status' => $data['attendance_status'],

                'arrival_time' => $data['arrival_time'] ?? null,

                'departure_time' => $data['departure_time'] ?? null,

                'remarks' => $data['remarks'] ?? null,

                'briefing_acknowledged' => $acknowledged,

                'acknowledged_at' => $acknowledged
                    ? (
                        $existing?->acknowledged_at
                        ?? now()
                    )
                    : null,

                'recorded_by' => $user->id,
            ];

            if ($existing?->isWorker()) {
                $existing->update($fields);

                continue;
            }

            $name = trim(
                $data['participant_name'] ?? ''
            );

            if ($name === '') {
                $this->fail(
                    'attendances',
                    'Additional participant name is required.'
                );
            }

            $company = trim(
                $data['company'] ?? ''
            );

            $duplicate = $talk->attendances()
                ->whereNull('worker_id')
                ->when(
                    $existing,
                    fn ($query) => $query->where(
                        'id',
                        '!=',
                        $existing->id
                    )
                )
                ->get()
                ->contains(
                    fn ($record) => Str::lower(
                        trim($record->participant_name)
                    ) === Str::lower($name)
                        && Str::lower(
                            trim($record->company ?? '')
                        ) === Str::lower($company)
                );

            if ($duplicate) {
                $this->fail(
                    'attendances',
                    'This additional participant is already recorded.'
                );
            }

            $fields = [
                ...$fields,

                'participant_type' => $data['participant_type'],

                'participant_name' => $name,

                'position' => $data['position'] ?? null,

                'company' => $company ?: null,
            ];

            if ($existing) {
                $existing->update($fields);
            } else {
                $talk->attendances()->create($fields);
            }
        }
    }

    // ==========================================
    // SUBMISSION VALIDATION
    // ==========================================

    private function mergePpe(ToolboxTalk $talk, array $rows): array
    {
        $ids = $talk->attendances()->pluck('id')->map(fn ($id) => (int) $id)->all();
        $active = $talk->attendances()->whereIn('attendance_status', ['present', 'late'])->pluck('id')->map(fn ($id) => (int) $id)->all();
        $stored = [];
        foreach ($talk->ppe_assessment ?? [] as $row) {
            $key = ($row['attendance_id'] ?? 'legacy').':'.$row['item'];
            $stored[$key] = $row;
        }
        $seen = [];
        foreach ($rows as $row) {
            $id = (int) ($row['attendance_id'] ?? 0);
            if (! $id) {
                continue;
            } // Legacy aggregate data cannot establish individual compliance.
            if (! in_array($id, $ids, true) || ! in_array($row['item'], ToolboxTalk::PPE_ITEMS, true)) {
                $this->fail('ppe_assessment', 'Invalid attendee or PPE item.');
            }
            $key = $id.':'.$row['item'];
            if (isset($seen[$key])) {
                $this->fail('ppe_assessment', 'Duplicate PPE assessment.');
            }
            $seen[$key] = true;
            if (! in_array($id, $active, true)) {
                continue;
            }
            $row['attendance_id'] = $id;
            $row['resolved'] = $row['status'] === 'non_compliant' && ! empty($row['resolved']);
            if ($row['resolved'] && ! filled($row['corrective_action'] ?? null)) {
                $this->fail('ppe_assessment', 'Document the corrective action before marking it resolved.');
            }
            $stored[$key] = $row;
        }

        return array_values($stored);
    }

    private function validateSubmission(
        ToolboxTalk $talk
    ): void {
        $errors = [];

        if (! $talk->conducted_by) {
            $errors['conducted_by'] =
                'Select the actual briefing conductor.';
        }

        if (! filled($talk->location)) {
            $errors['location'] =
                'Briefing location is required.';
        }

        if (! $talk->start_time) {
            $errors['start_time'] =
                'Briefing start time is required.';
        }

        if (! $talk->hasSafetyTopics()) {
            $errors['safety_topics'] =
                'Select at least one safety topic.';
        }

        if (! $talk->hasCompleteAttendance()) {
            $errors['attendances'] =
                'Complete all required attendance records.';
        }

        if (
            $talk->attendances()->get()->contains(
                fn ($record) => ! $record->hasValidParticipant()
                    || (
                        $record->hasAttended()
                        && ! $record->hasAcknowledgedBriefing()
                    )
            )
        ) {
            $errors['attendance_acknowledgment'] =
                'Verify participant information and briefing acknowledgment.';
        }

        if ($talk->isSiteToolbox()) {
            if (! filled($talk->work_scope)) {
                $errors['work_scope'] =
                    'Describe the scheduled work activities.';
            }

            if (empty($talk->hazards)) {
                $errors['hazards'] =
                    'Complete the hazard assessment.';
            }

            if (empty($talk->ppe_assessment)) {
                $errors['ppe_assessment'] =
                    'Complete the PPE assessment.';
            }

            if (! filled($talk->nearest_hospital)) {
                $errors['nearest_hospital'] =
                    'Identify the nearest hospital.';
            }
        }

        foreach ($talk->hazards ?? [] as $hazard) {
            if (! filled($hazard['control'] ?? null)) {
                $errors['hazards'] =
                    'Provide controls for identified hazards.';
            }
        }

        if ($talk->isSiteToolbox() || ! empty($talk->ppe_assessment)) {
            $summary = $talk->ppeSummary();
            if (! $summary['attendees'] || $summary['not_assessed']) {
                $errors['ppe_assessment'] = 'Assess every PPE item for every present or late attendee.';
            } elseif ($summary['unresolved']) {
                $errors['ppe_assessment'] = 'Resolve and document PPE exceptions before submission.';
            }
        }
        $permits = collect($talk->work_permits ?? [])->keyBy('permit');
        foreach (ToolboxTalk::PERMIT_ITEMS as $name) {
            $permit = $permits->get($name);
            if (! $permit && ! $talk->isSiteToolbox()) {
                continue;
            }
            if (! in_array($permit['status'] ?? null, ['available', 'not_applicable'], true)
                || (($permit['status'] ?? null) === 'available' && ! filled($permit['reference_number'] ?? null))) {
                $errors['work_permits'] = 'Assess all permits and provide references for required permits.';
            }
        }

        if (
            $talk->start_time
            && $talk->end_time
            && $talk->end_time < $talk->start_time
        ) {
            $errors['end_time'] =
                'End time cannot precede start time.';
        }

        if ($errors !== []) {
            throw ValidationException::withMessages(
                $errors
            );
        }
    }

    // ==========================================
    // DATE VALIDATION
    // ==========================================

    private function validateTalkDate(
        ToolboxTalk $talk
    ): void {
        if ($talk->isFutureBriefing()) {
            $this->fail(
                'briefing_date',
                'Future briefings cannot be filed yet.'
            );
        }

        if ($talk->isSiteToolbox()) {
            if (
                ! $talk->deployment
                || (int) $talk->project_id
                    !== (int) $talk->deployment->project_id
            ) {
                $this->fail(
                    'deployment',
                    'Invalid deployment relationship.'
                );
            }

            $this->scheduleService->validateSiteDate(
                $talk->deployment,
                $talk->briefing_date->format('Y-m-d')
            );
        }
    }

    // ==========================================
    // REFERENCE NUMBER
    // ==========================================

    private function assignReferenceNumber(
        ToolboxTalk $talk
    ): void {
        $talk->update([
            'reference_number' => sprintf(
                'TT-%s-%06d',
                $talk->briefing_date->format('ymd'),
                $talk->id
            ),
        ]);
    }

    // ==========================================
    // ROLE AND ACCESS CONTROL
    // ==========================================

    private function role(User $user): string
    {
        return $user->role instanceof \BackedEnum
            ? (string) $user->role->value
            : (string) $user->role;
    }

    private function ensureAuthorizedRole(
        User $user
    ): void {
        abort_unless(
            in_array(
                $this->role($user),
                ['project_planner', 'foreman'],
                true
            ),
            403
        );
    }

    private function ensureDeploymentAccess(
        User $user,
        Deployment $deployment
    ): void {
        $this->ensureAuthorizedRole($user);

        if ($this->role($user) === 'foreman') {
            abort_unless(
                (int) $deployment->foreman_id
                    === (int) $user->id,
                403
            );
        }
    }

    private function ensureTalkAccess(
        User $user,
        ToolboxTalk $talk
    ): void {
        $this->ensureAuthorizedRole($user);

        if ($this->role($user) === 'project_planner') {
            return;
        }

        if ($talk->isGeneralToolbox()) {
            abort_unless(
                (int) $talk->created_by
                    === (int) $user->id,
                403
            );

            return;
        }

        abort_unless(
            $talk->deployment !== null
            && (int) $talk->deployment->foreman_id
                === (int) $user->id,
            403
        );
    }

    private function ensureConductorAccess(
        User $user,
        ?int $conductorId
    ): void {
        if (
            $conductorId !== null
            && $this->role($user) === 'foreman'
        ) {
            abort_unless(
                $conductorId === (int) $user->id,
                403
            );
        }
    }

    private function ensureEditable(
        ToolboxTalk $talk
    ): void {
        if (! $talk->isEditable()) {
            $this->fail(
                'toolbox_talk',
                'Submitted Toolbox Talks cannot be edited.'
            );
        }
    }

    private function fail(
        string $field,
        string $message
    ): never {
        throw ValidationException::withMessages([
            $field => $message,
        ]);
    }
}
