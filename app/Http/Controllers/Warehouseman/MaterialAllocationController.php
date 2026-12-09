<?php

namespace App\Http\Controllers\Warehouseman;

use App\Enums\ProjectStage;
use App\Http\Controllers\Controller;
use App\Models\MaterialAllocation;
use App\Services\MaterialAllocationService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class MaterialAllocationController extends Controller
{
    public function __construct(
        private MaterialAllocationService $allocationService
    ) {}

    // ==========================================
    // MATERIAL ALLOCATIONS DIRECTORY
    // ==========================================

    public function index(Request $request)
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],

            'status' => [
                'nullable',
                'in:all,active,reserved,partially_released,released,cancelled,closed',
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

        $query = MaterialAllocation::query()
            ->with([
                'inventory.material',
                'requisitionItem.requisition.project',
                'allocator:id,name',
                'releaser:id,name',
                'canceller:id,name',
            ]);

        // ======================================
        // SEARCH
        // ======================================

        if ($search !== '') {
            $query->where(function ($query) use ($search) {
                $query
                    ->where(
                        'allocation_code',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhereHas(
                        'inventory.material',
                        function ($materialQuery) use ($search) {
                            $materialQuery
                                ->where(
                                    'material_code',
                                    'like',
                                    "%{$search}%"
                                )
                                ->orWhere(
                                    'description',
                                    'like',
                                    "%{$search}%"
                                );
                        }
                    )
                    ->orWhereHas(
                        'requisitionItem.requisition',
                        function ($requisitionQuery) use ($search) {
                            $requisitionQuery->where(
                                'requisition_code',
                                'like',
                                "%{$search}%"
                            );
                        }
                    )
                    ->orWhereHas(
                        'requisitionItem.requisition.project',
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
                                );
                        }
                    );
            });
        }

        // ======================================
        // STATUS FILTER
        // ======================================

        if ($status === 'active') {
            $query->active();

        } elseif ($status !== 'all') {
            $query->where('status', $status);
        }

        $allocations = $query
            ->latest('allocated_at')
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        // ======================================
        // ACTION PERMISSIONS
        // ======================================

        $allocations->through(function ($allocation) {
            return [
                ...$allocation->toArray(),

                'permissions' =>
                    $this->allocationPermissions($allocation),
            ];
        });

        // ======================================
        // STATISTICS
        // ======================================

        $statistics = [
            'total' =>
                MaterialAllocation::count(),

            'active' =>
                MaterialAllocation::active()->count(),

            'reserved' =>
                MaterialAllocation::reserved()->count(),

            'partially_released' =>
                MaterialAllocation::where(
                    'status',
                    'partially_released'
                )->count(),

            'released' =>
                MaterialAllocation::released()->count(),

            'cancelled' =>
                MaterialAllocation::cancelled()->count(),

            'closed' =>
                MaterialAllocation::where(
                    'status',
                    'closed'
                )->count(),
        ];

        return Inertia::render(
            'warehouseman/allocations',
            [
                'allocations' => $allocations,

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
    // VIEW ALLOCATION DETAILS
    // ==========================================

    public function show(
        MaterialAllocation $allocation
    ) {
        $allocation->load([
            'inventory.material',
            'requisitionItem.requisition.project',
            'allocator:id,name',
            'releaser:id,name',
            'canceller:id,name',
        ]);

        $movements = $allocation->inventory
            ->stockMovements()
            ->where(
                'material_requisition_item_id',
                $allocation->material_requisition_item_id
            )
            ->where(
                'reference_number',
                $allocation->allocation_code
            )
            ->with('performer:id,name')
            ->latest('performed_at')
            ->latest('id')
            ->get();

        return response()->json([
            'allocation' => $allocation,

            'movements' => $movements,

            'permissions' =>
                $this->allocationPermissions($allocation),
        ]);
    }

    // ==========================================
    // RELEASE RESERVED MATERIAL
    // ==========================================

    public function release(
        Request $request,
        MaterialAllocation $allocation
    ) {
        $validated = $request->validate([
            'quantity' => [
                'required',
                'numeric',
                'decimal:0,4',
                'min:0.0001',
                'max:99999999999.9999',
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        $result = $this->allocationService->release(
            allocationId: $allocation->id,

            quantity: (string) $validated['quantity'],

            actorId: $request->user()->id,

            remarks: $validated['remarks'] ?? null
        );

        $message = $result->status === 'released'
            ? 'All allocated materials have been released.'
            : 'Material release recorded successfully.';

        return back()->with('success', $message);
    }

    // ==========================================
    // CANCEL RESERVED MATERIAL
    // ==========================================

    public function cancel(
        Request $request,
        MaterialAllocation $allocation
    ) {
        $validated = $request->validate([
            'quantity' => [
                'required',
                'numeric',
                'decimal:0,4',
                'min:0.0001',
                'max:99999999999.9999',
            ],

            'reason' => [
                'required',
                'string',
                'max:2000',
                'regex:/\S/u',
            ],
        ]);

        $this->allocationService->cancel(
            allocationId: $allocation->id,

            quantity: (string) $validated['quantity'],

            actorId: $request->user()->id,

            reason: trim($validated['reason'])
        );

        return back()->with(
            'success',
            'Reservation cancelled. Stock has been returned to available inventory.'
        );
    }

    // ==========================================
    // ALLOCATION ACTION PERMISSIONS
    // ==========================================

    private function allocationPermissions(
        MaterialAllocation $allocation
    ): array {
        $requisition =
            $allocation->requisitionItem?->requisition;

        $project = $requisition?->project;

        if (!$requisition || !$project) {
            return [
                'can_release' => false,
                'can_cancel' => false,
            ];
        }

        $active = $allocation->isActive();

        return [
            'can_release' =>
                $active
                && !$project->isCompleted()
                && !$project->isOnHold()
                && $requisition->status === 'allocated',

            'can_cancel' =>
                $active
                && !$project->isCompleted()
                && $requisition->status !== 'cancelled'
                && $project->current_stage ===
                    ProjectStage::MaterialRequisition,
        ];
    }
}