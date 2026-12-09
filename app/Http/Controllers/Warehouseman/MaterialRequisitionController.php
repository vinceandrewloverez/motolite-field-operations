<?php

namespace App\Http\Controllers\Warehouseman;

use App\Http\Controllers\Controller;
use App\Models\Inventory;
use App\Models\MaterialRequisition;
use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use App\Services\MaterialAvailabilityService;
use App\Services\MaterialAllocationService;
use App\Services\MaterialRevalidationService;

class MaterialRequisitionController extends Controller
{
    // ==========================================
    // MATERIAL REQUISITION DIRECTORY
    // ==========================================

    public function index(Request $request)
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],

            'status' => [
                'nullable',
                'in:all,submitted,under_review,partially_available,unavailable,available,allocated,cancelled',
            ],

            'per_page' => [
                'nullable',
                'integer',
                'in:25,50,100',
            ],
        ]);

        $search = trim($validated['search'] ?? '');
        $status = $validated['status'] ?? 'all';
        $perPage = $validated['per_page'] ?? 25;

        $query = MaterialRequisition::query()
            ->whereNotNull('submitted_at')
            ->where('status', '!=', 'draft')
            ->with([
                'project:id,project_code,project_name,status,current_stage',
                'requester:id,name',
                'reviewer:id,name',
            ])
            ->withCount('items');

        // ======================================
        // SEARCH
        // ======================================

        if ($search !== '') {
            $query->where(function ($query) use ($search) {
                $query
                    ->where(
                        'requisition_code',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhereHas(
                        'project',
                        function ($projectQuery) use ($search) {
                            $projectQuery
                                ->where(
                                    'project_code',
                                    'like',
                                    "%{$search}%"
                                )
                                ->orWhere(
                                    'project_name',
                                    'like',
                                    "%{$search}%"
                                )
                                ->orWhere(
                                    'client_name',
                                    'like',
                                    "%{$search}%"
                                );
                        }
                    )
                    ->orWhereHas(
                        'requester',
                        fn ($userQuery) =>
                            $userQuery->where(
                                'name',
                                'like',
                                "%{$search}%"
                            )
                    );
            });
        }

        // ======================================
        // STATUS FILTER
        // ======================================

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $requisitions = $query
            ->latest('submitted_at')
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        // ======================================
        // STATISTICS
        // ======================================

        $counts = MaterialRequisition::query()
            ->whereNotNull('submitted_at')
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $statistics = [
            'submitted' =>
                (int) ($counts['submitted'] ?? 0),

            'under_review' =>
                (int) ($counts['under_review'] ?? 0),

            'with_shortages' =>
                (int) ($counts['partially_available'] ?? 0)
                + (int) ($counts['unavailable'] ?? 0),

            'available' =>
                (int) ($counts['available'] ?? 0),

            'allocated' =>
                (int) ($counts['allocated'] ?? 0),

            'cancelled' =>
                (int) ($counts['cancelled'] ?? 0),
        ];

        return Inertia::render(
            'warehouseman/requisitions/index',
            [
                'requisitions' => $requisitions,

                'statistics' => $statistics,

                'filters' => [
                    'search' => $search,
                    'status' => $status,
                    'per_page' => $perPage,
                ],
            ]
        );
    }

    // ==========================================
    // REQUISITION DETAILS
    // ==========================================

    public function show(
        MaterialRequisition $requisition
    ) {
        $this->ensureSubmitted($requisition);

        $requisition->load([
            'project',
            'requester:id,name',
            'reviewer:id,name',
            'items.material',
            'items.allocations',
        ]);

        // Retrieve inventory records in one query.

        $materialIds = $requisition->items
            ->pluck('material_id')
            ->filter()
            ->unique()
            ->values();

        $inventories = Inventory::query()
            ->whereIn('material_id', $materialIds)
            ->get()
            ->keyBy('material_id');

        // ======================================
        // PREPARE MATERIAL DETAILS
        // ======================================

        $items = $requisition->items->map(
            function ($item) use ($inventories) {
                $inventory = $inventories->get(
                    $item->material_id
                );

                $remaining = bcsub(
                    $item->requested_quantity,
                    $item->allocated_quantity,
                    4
                );

                if (bccomp($remaining, '0', 4) < 0) {
                    $remaining = '0.0000';
                }

                return [
                    ...$item->toArray(),

                    'remaining_quantity' => $remaining,

                    'inventory' => $inventory
                        ? [
                            'id' => $inventory->id,

                            'on_hand_quantity' =>
                                $inventory->on_hand_quantity,

                            'reserved_quantity' =>
                                $inventory->reserved_quantity,

                            'available_quantity' =>
                                $inventory->available_quantity,

                            'storage_location' =>
                                $inventory->storage_location,

                            'stock_status' =>
                                $inventory->stock_status,
                        ]
                        : null,

                    'stock_recorded' =>
                        $inventory !== null,
                ];
            }
        )->values();

        return Inertia::render(
            'warehouseman/requisitions/show',
            [
                'requisition' => $requisition,

                'items' => $items,

                'permissions' => [
                    'can_start_review' =>
                        $requisition->status === 'submitted',

                    'can_check_availability' =>
                        in_array(
                            $requisition->status,
                            [
                                'under_review',
                                'partially_available',
                                'unavailable',
                                'available',
                            ],
                            true
                        ),

                    'can_revalidate' => in_array($requisition->status, ['under_review', 'partially_available', 'unavailable', 'available'], true),

                    'can_allocate' =>
                        $requisition->status === 'available',
                ],
            ]
        );
    }

    // ==========================================
    // START WAREHOUSE REVIEW
    // ==========================================

    public function startReview(
        Request $request,
        MaterialRequisition $requisition
    ) {
        DB::transaction(function () use (
            $request,
            $requisition
        ) {
            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($requisition->project_id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisition->id);

            $this->ensureSubmitted($requisition);

            if ($project->isCompleted()) {
                throw ValidationException::withMessages([
                    'requisition' =>
                        'This project is already completed.',
                ]);
            }

            if ($requisition->status !== 'submitted') {
                throw ValidationException::withMessages([
                    'requisition' =>
                        'This requisition is no longer awaiting review.',
                ]);
            }

            $requisition->update([
                'status' => 'under_review',

                'reviewed_by' =>
                    $request->user()->id,
            ]);
        }, 3);

        return back()->with(
            'success',
            'Material requisition is now under review.'
        );
    }

    // ==========================================
// CONFIRM MATERIAL AVAILABILITY
// ==========================================

public function confirmAvailability(
    Request $request,
    MaterialRequisition $requisition,
    MaterialAvailabilityService $availabilityService
) {
    $validated = $request->validate([
        'remarks' => [
            'nullable',
            'string',
            'max:2000',
        ],
    ]);

    $result = $availabilityService->confirm(
        requisitionId: $requisition->id,
        actorId: $request->user()->id,
        remarks: $validated['remarks'] ?? null
    );

    $message = match ($result->status) {
        'available' =>
            'All requested materials are available.',

        'partially_available' =>
            'Material shortages have been recorded.',

        'unavailable' =>
            'Required materials are unavailable.',

        'allocated' =>
            'All requested materials are already allocated.',

        default =>
            'Availability review completed.',
    };

    return back()->with('success', $message);
}

// ==========================================
// REVALIDATE REQUISITION MATERIALS
// ==========================================

public function revalidate(
    Request $request,
    MaterialRequisition $requisition,
    MaterialRevalidationService $revalidationService
) {
    $this->ensureSubmitted($requisition);

    $result = $revalidationService->revalidate(
        requisitionId: $requisition->id
    );

    $summary = $result['summary'];

    $message = sprintf(
        'Revalidation completed. %d verified, %d newly verified, '
        .'%d require review, %d require manual procurement, '
        .'and %d allocated items skipped.',
        $summary['verified'],
        $summary['newly_verified'],
        $summary['requires_review'],
        $summary['manual_procurement'],
        $summary['skipped_allocated']
    );

    return back()->with('success', $message);
}

    // ==========================================
    // SUBMITTED REQUISITION VALIDATION
    // ==========================================

    public function allocate(Request $request, MaterialRequisition $requisition, MaterialAllocationService $service)
    {
        $request->validate(['confirmed' => ['required', 'accepted']]);
        DB::transaction(function () use ($request, $requisition, $service) {
            $project = Project::query()->lockForUpdate()->findOrFail($requisition->project_id);
            $current = MaterialRequisition::query()->lockForUpdate()->findOrFail($requisition->id);
            $this->ensureSubmitted($current);
            if ($project->isCompleted() || $current->status !== 'available') {
                throw ValidationException::withMessages(['requisition' => 'Confirm availability before allocation.']);
            }
            $items = $current->items()->orderBy('id')->lockForUpdate()->get();
            if ($items->isEmpty()) {
                throw ValidationException::withMessages(['requisition' => 'No materials to allocate.']);
            }
            foreach ($items as $item) {
                $remaining = bcsub($item->requested_quantity, $item->allocated_quantity, 4);
                if (bccomp($remaining, '0', 4) <= 0) continue;
                if (!$item->is_verified || $item->is_manual_pr || !$item->material_id || !$item->material?->isUsable()) {
                    throw ValidationException::withMessages(['requisition' => 'Resolve material verification and procurement before allocation.']);
                }
                $service->allocate(itemId: $item->id, quantity: $remaining, actorId: $request->user()->id);
            }
        }, 3);
        return back()->with('success', 'Materials reserved successfully.');
    }

    private function ensureSubmitted(
        MaterialRequisition $requisition
    ): void {
        abort_if(
            $requisition->submitted_at === null
                || $requisition->status === 'draft',
            404
        );
    }
}