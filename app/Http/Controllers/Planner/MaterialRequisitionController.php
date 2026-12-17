<?php

namespace App\Http\Controllers\Planner;

use App\Http\Controllers\Controller;
use App\Models\MaterialRequisition;
use App\Models\Project;
use App\Models\ProjectBomItem;
use App\Services\MaterialValidationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class MaterialRequisitionController extends Controller
{
    public function __construct(
        private MaterialValidationService $materialValidator
    ) {}

    // ==========================================
    // REQUISITION DIRECTORY
    // ==========================================

    // Read-only centralized requisition directory.
    public function directory()
    {
        $records = MaterialRequisition::query()
            ->with(['project', 'items.allocations'])
            ->latest('id')
            ->get()
            ->map(function (MaterialRequisition $requisition) {
                $items = $requisition->items->map(function ($item) {
                    $released = '0.0000';
                    foreach ($item->allocations as $allocation) {
                        $released = bcadd($released, (string) $allocation->released_quantity, 4);
                    }
                    $issue = match ($item->availability_status) {
                        'manual_procurement' => 'Manual procurement required',
                        'requires_review' => 'Material validation requires review',
                        'partially_available' => 'Partial stock availability',
                        'unavailable' => 'Stock unavailable',
                        default => null,
                    };

                    return [
                        'id' => $item->id,
                        'code' => $item->material_code ?? '',
                        'description' => $item->description,
                        'unit' => $item->unit,
                        'requested' => (float) $item->requested_quantity,
                        'available' => $item->available_quantity === null ? null : (float) $item->available_quantity,
                        'released' => (float) $released,
                        'issue' => $issue,
                    ];
                })->values();
                $status = Str::headline((string) $requisition->status);

                return [
                    'code' => $requisition->requisition_code,
                    'project' => $requisition->project?->project_name ?? 'Unknown project',
                    'required' => $requisition->required_date?->format('Y-m-d'),
                    'status' => $status,
                    'items' => $items,
                    'note' => $requisition->warehouse_remarks ?: null,
                    'detail_url' => $requisition->project ? route('planner.projects.requisitions.show', [$requisition->project, $requisition]) : null,
                ];
            })->values();

        return Inertia::render('planner/material-requisitions', ['records' => $records]);
    }

    public function index(Project $project)
    {
        $requisitions = $project->materialRequisitions()
            ->with([
                'requester:id,name',
                'reviewer:id,name',
            ])
            ->withCount('items')
            ->latest('id')
            ->get();

        return Inertia::render(
            'planner/material-requisitions/index',
            [
                'project' => $project,
                'requisitions' => $requisitions,
                'can_create' => $project->canPrepareRequisition(),
            ]
        );
    }

    public function workspaceData(Project $project): array
    {
        $canCreate = $project->canPrepareRequisition();
        return [
            'can_create' => $canCreate,
            'materials' => $canCreate ? $this->getAvailableBomItems($project) : [],
            'requisitions' => $project->materialRequisitions()
                ->with(['items.allocations', 'requester:id,name', 'reviewer:id,name'])
                ->latest('id')->get(),
        ];
    }

    // ==========================================
    // CREATE REQUISITION
    // ==========================================

    public function create(Project $project)
    {
        $this->ensureProjectEligible($project);

        return Inertia::render(
            'planner/material-requisitions/create',
            [
                'project' => $project,
                'materials' => $this->getAvailableBomItems($project),
            ]
        );
    }

    // ==========================================
    // SAVE NEW DRAFT
    // ==========================================

    public function store(
        Request $request,
        Project $project
    ) {
        $validated = $this->validateRequest($request);

        $requisition = DB::transaction(function () use (
            $request,
            $project,
            $validated
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $this->ensureProjectEligible($project);

            $requisition = MaterialRequisition::create([
                'requisition_code' => 'MR-'.Str::ulid(),

                'project_id' => $project->id,

                'requested_by' => $request->user()->id,

                'required_date' => $validated['required_date'] ?? null,

                'remarks' => $validated['remarks'] ?? null,

                'status' => 'draft',
            ]);

            $requisition->update([
                'requisition_code' => sprintf(
                    'MR-%06d',
                    $requisition->id
                ),
            ]);

            $this->saveItems(
                $project,
                $requisition,
                $validated['items']
            );

            return $requisition;
        });

        if ($this->fromProjectWorkspace($request)) {
            return redirect()->route('planner.projects', [
                'project' => $project->id,
                'workspace' => 'material_requisition',
            ])->with('success', 'Material requisition draft created.');
        }

        return redirect()
            ->route(
                'planner.projects.requisitions.show',
                [
                    $project,
                    $requisition,
                ]
            )
            ->with(
                'success',
                'Material requisition draft created.'
            );
    }

    // ==========================================
    // VIEW REQUISITION
    // ==========================================

    public function show(
        Project $project,
        MaterialRequisition $requisition
    ) {
        $this->verifyOwnership(
            $project,
            $requisition
        );

        $requisition->load([
            'items',
            'requester:id,name',
            'reviewer:id,name',
        ]);

        return Inertia::render(
            'planner/material-requisitions/show',
            [
                'project' => $project,
                'requisition' => $requisition,

                'can_edit' => $requisition->isDraft()
                    && $project->canPrepareRequisition(),

                'materials' => $requisition->isDraft()
                        ? $this->getAvailableBomItems($project)
                        : [],
            ]
        );
    }

    // ==========================================
    // UPDATE DRAFT
    // ==========================================

    public function update(
        Request $request,
        Project $project,
        MaterialRequisition $requisition
    ) {
        $this->verifyOwnership(
            $project,
            $requisition
        );

        $validated = $this->validateRequest($request);

        DB::transaction(function () use (
            $project,
            $requisition,
            $validated
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisition->id);

            $this->ensureProjectEligible($project);

            $this->ensureDraft($requisition);

            $requisition->update([
                'required_date' => $validated['required_date'] ?? null,

                'remarks' => $validated['remarks'] ?? null,
            ]);

            $requisition->items()->delete();

            $this->saveItems(
                $project,
                $requisition,
                $validated['items']
            );
        });

        return back()->with(
            'success',
            'Material requisition updated successfully.'
        );
    }

    // ==========================================
    // SUBMIT TO WAREHOUSE
    // ==========================================

    public function submit(
        Project $project,
        MaterialRequisition $requisition
    ) {
        $this->verifyOwnership(
            $project,
            $requisition
        );

        DB::transaction(function () use (
            $project,
            $requisition
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisition->id);

            $this->ensureProjectEligible($project);

            $this->ensureDraft($requisition);

            $items = $requisition->items()->get();

            if ($items->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => 'Select at least one material.',
                ]);
            }

            // Recheck current BOM revisions and
            // cumulative requested quantities.

            $bomItems = ProjectBomItem::query()
                ->where('project_id', $project->id)
                ->active()
                ->whereIn(
                    'id',
                    $items->pluck('project_bom_item_id')
                )
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $validation = $this->materialValidator
                ->validateItems(
                    $bomItems->values()->toArray()
                );

            $results = collect($validation)
                ->keyBy('id');

            foreach ($items as $item) {
                $bomItem = $bomItems->get(
                    $item->project_bom_item_id
                );

                if (! $bomItem) {
                    throw ValidationException::withMessages([
                        'items' => 'A BOM revision has changed. '
                            .'Update the requisition first.',
                    ]);
                }

                $this->ensureQuantityAvailable(
                    $bomItem,
                    $item->requested_quantity
                );

                $result = $results->get($bomItem->id);

                if (! $result) {
                    throw ValidationException::withMessages([
                        'items' => 'Material validation failed.',
                    ]);
                }

                // Submission records demand, not approval to allocate stock.
                $isManual = (bool) $result['is_manual_pr'];
                $isVerified = ! $isManual && (bool) $result['is_verified']
                    && ! empty($result['material_id']);

                // Refresh the material snapshot using
                // server-validated information.

                $item->update([
                    'material_id' => $result['material_id'] ?? null,

                    'material_code' => $result['material_code'],

                    'description' => $bomItem->description,

                    'unit' => $bomItem->unit,

                    'bom_quantity' => $bomItem->quantity,

                    'is_verified' => $isVerified,

                    'is_manual_pr' => $isManual,

                    'validation_status' => $result['validation_status'],

                    'availability_status' => $isManual
                        ? 'manual_procurement'
                        : ($isVerified ? 'pending' : 'requires_review'),
                ]);
            }

            $requisition->update([
                'status' => 'submitted',
                'submitted_at' => now(),
            ]);
        });

        return back()->with(
            'success',
            'Material requisition submitted to Warehouse.'
        );
    }

    // ==========================================
    // DELETE UNSUBMITTED DRAFT
    // ==========================================

    public function destroy(
        Project $project,
        MaterialRequisition $requisition
    ) {
        $this->verifyOwnership(
            $project,
            $requisition
        );

        DB::transaction(function () use (
            $project,
            $requisition
        ) {
            Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisition->id);

            $this->ensureDraft($requisition);

            $requisition->delete();
        });

        if ($this->fromProjectWorkspace(request())) {
            return redirect()->route('planner.projects', [
                'project' => $project->id,
                'workspace' => 'material_requisition',
            ])->with('success', 'Draft requisition removed.');
        }

        return redirect()
            ->route(
                'planner.projects.requisitions.index',
                $project
            )
            ->with(
                'success',
                'Draft requisition removed.'
            );
    }

    // ==========================================
    // CANCEL REQUISITION
    // ==========================================

    public function cancel(
        Request $request,
        Project $project,
        MaterialRequisition $requisition
    ) {
        $this->verifyOwnership(
            $project,
            $requisition
        );

        $validated = $request->validate([
            'reason' => [
                'required',
                'string',
                'max:2000',
            ],
        ]);

        DB::transaction(function () use (
            $project,
            $requisition,
            $validated
        ) {
            Project::query()
                ->lockForUpdate()
                ->findOrFail($project->id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisition->id);

            if (! in_array(
                $requisition->status,
                ['draft', 'submitted'],
                true
            )) {
                throw ValidationException::withMessages([
                    'requisition' => 'This requisition can no longer '
                        .'be cancelled by the Planner.',
                ]);
            }

            if (
                $requisition->items()
                    ->where('allocated_quantity', '>', 0)
                    ->exists()
            ) {
                throw ValidationException::withMessages([
                    'requisition' => 'Allocated materials must be '
                        .'resolved by the Warehouse.',
                ]);
            }

            $requisition->update([
                'status' => 'cancelled',

                'remarks' => trim(
                    ($requisition->remarks ?? '')
                    ."\nCancellation reason: "
                    .$validated['reason']
                ),
            ]);
        });

        return back()->with(
            'success',
            'Material requisition cancelled.'
        );
    }

    // ==========================================
    // RETRIEVE ACTIVE BOM MATERIALS
    // ==========================================

    public function getAvailableBomItems(
        Project $project
    ): array {
        $items = $project->bomItems()
            ->active()
            ->with([
                'document:id,title,revision',
            ])
            ->withSum(
                'submittedRequisitionItems as requested_total',
                'requested_quantity'
            )
            ->withSum(
                'submittedRequisitionItems as allocated_total',
                'allocated_quantity'
            )
            ->orderBy('project_document_id')
            ->orderBy('source_row')
            ->orderBy('id')
            ->get();

        $validated = $this->materialValidator
            ->validateItems($items->toArray());

        return collect($validated)
            ->map(function ($item) {
                $requested = $item['requested_total'] ?? '0';

                $remaining = max(
                    0,
                    $this->quantityUnits($item['quantity'])
                    - $this->quantityUnits($requested)
                );

                $item['requested_quantity'] =
                    $this->formatQuantity(
                        $this->quantityUnits($requested)
                    );

                $item['allocated_quantity'] =
                    $this->formatQuantity(
                        $this->quantityUnits(
                            $item['allocated_total'] ?? '0'
                        )
                    );

                $item['remaining_quantity'] =
                    $this->formatQuantity($remaining);

                $item['can_request'] =
                    $remaining > 0;

                $item['can_submit'] =
                    $remaining > 0;

                return $item;
            })
            ->values()
            ->all();
    }

    // ==========================================
    // SAVE REQUISITION ITEMS
    // ==========================================

    private function saveItems(
        Project $project,
        MaterialRequisition $requisition,
        array $items
    ): void {
        $bomItems = ProjectBomItem::query()
            ->where('project_id', $project->id)
            ->active()
            ->whereIn(
                'id',
                collect($items)->pluck('project_bom_item_id')
            )
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        $validation = $this->materialValidator
            ->validateItems(
                $bomItems->values()->toArray()
            );

        $results = collect($validation)
            ->keyBy('id');

        foreach ($items as $index => $item) {
            $bomItem = $bomItems->get(
                $item['project_bom_item_id']
            );

            if (! $bomItem) {
                throw ValidationException::withMessages([
                    "items.{$index}.project_bom_item_id" => 'Invalid or inactive BOM material.',
                ]);
            }

            $this->ensureQuantityAvailable(
                $bomItem,
                $item['requested_quantity']
            );

            $result = $results->get($bomItem->id);

            if (! $result) {
                throw ValidationException::withMessages([
                    "items.{$index}" => 'Unable to validate material.',
                ]);
            }

            $requisition->items()->create([
                'project_bom_item_id' => $bomItem->id,

                'material_id' => $result['material_id'] ?? null,

                'material_code' => $result['material_code'],

                'description' => $bomItem->description,

                'unit' => $bomItem->unit,

                'bom_quantity' => $bomItem->quantity,

                'requested_quantity' => $item['requested_quantity'],

                'available_quantity' => null,

                'allocated_quantity' => 0,

                'is_manual_pr' => $result['is_manual_pr'],

                'is_verified' => $result['is_verified'],

                'validation_status' => $result['validation_status'],

                'availability_status' => $result['is_manual_pr']
                        ? 'manual_procurement'
                        : ($result['is_verified'] && ! empty($result['material_id'])
                            ? 'pending' : 'requires_review'),

                'remarks' => $item['remarks'] ?? null,
            ]);
        }
    }

    // ==========================================
    // REQUEST VALIDATION
    // ==========================================

    private function validateRequest(
        Request $request
    ): array {
        return $request->validate([
            'required_date' => [
                'nullable',
                'date_format:Y-m-d',
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],

            'items' => [
                'required',
                'array',
                'min:1',
                'max:5000',
            ],

            'items.*.project_bom_item_id' => [
                'required',
                'integer',
                'distinct',
                'exists:project_bom_items,id',
            ],

            'items.*.requested_quantity' => [
                'required',
                'numeric',
                'decimal:0,4',
                'min:0.0001',
                'max:99999999999.9999',
            ],

            'items.*.remarks' => [
                'nullable',
                'string',
                'max:1000',
            ],
        ]);
    }

    // ==========================================
    // QUANTITY VALIDATION
    // ==========================================

    private function ensureQuantityAvailable(
        ProjectBomItem $bomItem,
        string|int|float $requested
    ): void {
        $previouslyRequested = $bomItem
            ->submittedRequisitionItems()
            ->sum('requested_quantity');

        $remaining = max(
            0,
            $this->quantityUnits($bomItem->quantity)
            - $this->quantityUnits($previouslyRequested)
        );

        $quantity = $this->quantityUnits($requested);

        if ($quantity <= 0 || $quantity > $remaining) {
            throw ValidationException::withMessages([
                'items' => 'Requested quantity for '
                    .$bomItem->description
                    .' exceeds the remaining BOM quantity of '
                    .$this->formatQuantity($remaining)
                    .' '.$bomItem->unit.'.',
            ]);
        }
    }

    // Convert decimal quantities to scaled integers
    // to avoid floating-point comparison errors.

    private function quantityUnits(
        string|int|float $value
    ): int {
        $value = trim((string) $value);

        if (! preg_match(
            '/^\d+(?:\.\d{1,4})?$/',
            $value
        )) {
            throw ValidationException::withMessages([
                'items' => 'Invalid material quantity.',
            ]);
        }

        $parts = explode('.', $value, 2);

        $whole = (int) $parts[0];

        $fraction = (int) str_pad(
            $parts[1] ?? '',
            4,
            '0'
        );

        return ($whole * 10000) + $fraction;
    }

    private function formatQuantity(
        int $value
    ): string {
        return intdiv($value, 10000)
            .'.'
            .str_pad(
                (string) ($value % 10000),
                4,
                '0',
                STR_PAD_LEFT
            );
    }

    // ==========================================
    // PROJECT ELIGIBILITY
    // ==========================================

    private function ensureProjectEligible(
        Project $project
    ): void {
        if (! $project->canPrepareRequisition()) {
            throw ValidationException::withMessages([
                'project' => 'This project is not currently eligible '
                    .'for material requisition.',
            ]);
        }
    }

    // ==========================================
    // DRAFT VALIDATION
    // ==========================================

    private function ensureDraft(
        MaterialRequisition $requisition
    ): void {
        if (! $requisition->isDraft()) {
            throw ValidationException::withMessages([
                'requisition' => 'Only draft requisitions can be modified.',
            ]);
        }
    }

    // ==========================================
    // PROJECT OWNERSHIP VALIDATION
    // ==========================================

    private function fromProjectWorkspace(Request $request): bool
    {
        $previous = parse_url((string) $request->headers->get('referer'));
        return is_array($previous)
            && ($previous['host'] ?? null) === $request->getHost()
            && rtrim($previous['path'] ?? '', '/') === '/planner/projects';
    }

    private function verifyOwnership(
        Project $project,
        MaterialRequisition $requisition
    ): void {
        abort_unless(
            (int) $requisition->project_id
                === (int) $project->id,
            404
        );
    }
}
