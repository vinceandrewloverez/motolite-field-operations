<?php

namespace App\Http\Controllers\Warehouseman;

use App\Http\Controllers\Controller;
use App\Models\Inventory;
use App\Models\Material;
use App\Services\InventoryService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class InventoryController extends Controller
{
    public function __construct(
        private InventoryService $inventoryService
    ) {}

    // ==========================================
    // INVENTORY DIRECTORY
    // ==========================================

    public function index(Request $request)
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],
            'status' => [
                'nullable',
                'in:all,in_stock,low_stock,out_of_stock,fully_reserved',
            ],
            'per_page' => ['nullable', 'integer', 'in:25,50,100'],
        ]);

        $search = trim($validated['search'] ?? '');
        $status = $validated['status'] ?? 'all';
        $perPage = $validated['per_page'] ?? 25;

        $query = Inventory::query()
            ->with(['material', 'updatedBy:id,name']);

        if ($search !== '') {
            $query->search($search);
        }

        match ($status) {
            'in_stock' => $query
                ->whereRaw('on_hand_quantity > reserved_quantity')
                ->where(function ($query) {
                    $query->whereNull('reorder_level')
                        ->orWhereRaw(
                            '(on_hand_quantity - reserved_quantity) > reorder_level'
                        );
                }),

            'low_stock' => $query->lowStock(),

            'out_of_stock' => $query->outOfStock(),

            'fully_reserved' => $query->fullyReserved(),

            default => null,
        };

        $inventories = $query
            ->select('inventories.*')
            ->addSelect(['sort_code' => Material::select('material_code')->whereColumn('materials.id', 'inventories.material_id')])
            ->orderByRaw("CASE WHEN (SELECT material_code FROM materials WHERE materials.id = inventories.material_id) REGEXP '^[0-9]+$' THEN 0 ELSE 1 END")
            ->orderByRaw("CASE WHEN (SELECT material_code FROM materials WHERE materials.id = inventories.material_id) REGEXP '^[0-9]+$' THEN CAST((SELECT material_code FROM materials WHERE materials.id = inventories.material_id) AS DECIMAL(50,0)) ELSE NULL END")
            ->orderBy('sort_code')
            ->orderBy('inventories.id')
            ->paginate($perPage)
            ->withQueryString();

        $inventories->through(fn (Inventory $inventory) => array_merge($inventory->toArray(), [
            'available_quantity' => $inventory->available_quantity,
            'stock_status' => $inventory->stock_status,
        ]));

        $statistics = [
            'total' => Inventory::count(),

            'in_stock' => Inventory::query()
                ->whereRaw('on_hand_quantity > reserved_quantity')
                ->where(function ($query) {
                    $query->whereNull('reorder_level')
                        ->orWhereRaw(
                            '(on_hand_quantity - reserved_quantity) > reorder_level'
                        );
                })
                ->count(),

            'low_stock' => Inventory::lowStock()->count(),

            'out_of_stock' => Inventory::outOfStock()->count(),

            'fully_reserved' =>
                Inventory::fullyReserved()->count(),

            'not_recorded' => Material::query()
                ->whereDoesntHave('inventory')
                ->count(),
        ];

        return Inertia::render('warehouseman/inventory', [
            'inventories' => $inventories,

            'statistics' => $statistics,

            'filters' => [
                'search' => $search,
                'status' => $status,
                'per_page' => $perPage,
            ],
        ]);
    }

    // ==========================================
    // SEARCH UNREGISTERED MATERIALS
    // ==========================================

    public function searchMaterials(Request $request)
    {
        $validated = $request->validate([
            'search' => [
                'required',
                'string',
                'min:2',
                'max:255',
            ],
        ]);

        $materials = Material::query()
            ->where('is_active', true)
            ->where('requires_review', false)
            ->whereDoesntHave('inventory')
            ->search(trim($validated['search']))
            ->orderBy('material_code')
            ->limit(30)
            ->get([
                'id',
                'material_code',
                'description',
                'unit',
            ]);

        return response()->json([
            'materials' => $materials,
        ]);
    }

    // ==========================================
    // REGISTER INVENTORY RECORD
    // ==========================================

    public function store(Request $request)
    {
        $validated = $request->validate([
            'material_id' => [
                'required',
                'integer',
                'exists:materials,id',
            ],

            'storage_location' => [
                'nullable',
                'string',
                'max:255',
            ],

            'reorder_level' => [
                'nullable',
                'numeric',
                'decimal:0,4',
                'min:0',
                'max:99999999999.9999',
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        $this->inventoryService->initializeInventory(
            materialId: $validated['material_id'],
            actorId: $request->user()->id,
            details: $validated
        );

        return back()->with(
            'success',
            'Inventory record created successfully.'
        );
    }

    // ==========================================
    // VIEW INVENTORY DETAILS
    // ==========================================

    public function show(Inventory $inventory)
    {
        $inventory->load([
            'material',
            'updatedBy:id,name',
        ]);

        $movements = $inventory->stockMovements()
            ->with('performer:id,name')
            ->latest('performed_at')
            ->latest('id')
            ->limit(20)
            ->get();

        return response()->json([
            'inventory' => array_merge($inventory->toArray(), [
                'available_quantity' => $inventory->available_quantity,
                'stock_status' => $inventory->stock_status,
            ]),
            'movements' => $movements,
        ]);
    }

    // ==========================================
    // UPDATE INVENTORY INFORMATION
    // ==========================================

    public function update(
        Request $request,
        Inventory $inventory
    ) {
        $validated = $request->validate([
            'storage_location' => [
                'nullable',
                'string',
                'max:255',
            ],

            'reorder_level' => [
                'nullable',
                'numeric',
                'decimal:0,4',
                'min:0',
                'max:99999999999.9999',
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        $inventory->update([
            ...$validated,
            'updated_by' => $request->user()->id,
        ]);

        return back()->with(
            'success',
            'Inventory information updated.'
        );
    }

    // ==========================================
    // STOCK IN
    // ==========================================

    public function stockIn(
        Request $request,
        Inventory $inventory
    ) {
        $validated = $this->validateMovement($request);

        $this->inventoryService->stockIn(
            inventoryId: $inventory->id,
            quantity: (string) $validated['quantity'],
            actorId: $request->user()->id,
            reference: $validated['reference_number'] ?? null,
            remarks: $validated['remarks'] ?? null
        );

        return back()->with(
            'success',
            'Stock receipt recorded successfully.'
        );
    }

    // ==========================================
    // STOCK OUT
    // ==========================================

    public function stockOut(
        Request $request,
        Inventory $inventory
    ) {
        $validated = $this->validateMovement($request);

        $this->inventoryService->stockOut(
            inventoryId: $inventory->id,
            quantity: (string) $validated['quantity'],
            actorId: $request->user()->id,
            reference: $validated['reference_number'] ?? null,
            remarks: $validated['remarks'] ?? null
        );

        return back()->with(
            'success',
            'Stock issue recorded successfully.'
        );
    }

    // ==========================================
    // PHYSICAL STOCK ADJUSTMENT
    // ==========================================

    public function adjust(
        Request $request,
        Inventory $inventory
    ) {
        $validated = $request->validate([
            'actual_quantity' => [
                'required',
                'numeric',
                'decimal:0,4',
                'min:0',
                'max:99999999999.9999',
            ],

            'reference_number' => [
                'nullable',
                'string',
                'max:100',
            ],

            'remarks' => [
                'required',
                'string',
                'max:2000',
                'regex:/\S/u',
            ],
        ]);

        $movement = $this->inventoryService->adjustStock(
            inventoryId: $inventory->id,
            actualQuantity: (string) $validated['actual_quantity'],
            actorId: $request->user()->id,
            remarks: $validated['remarks'],
            reference: $validated['reference_number'] ?? null
        );

        return back()->with(
            'success',
            $movement
                ? 'Stock adjustment recorded successfully.'
                : 'Physical count confirmed. No adjustment required.'
        );
    }

    // ==========================================
    // SHARED MOVEMENT VALIDATION
    // ==========================================

    private function validateMovement(Request $request): array
    {
        return $request->validate([
            'quantity' => [
                'required',
                'numeric',
                'decimal:0,4',
                'min:0.0001',
                'max:99999999999.9999',
            ],

            'reference_number' => [
                'nullable',
                'string',
                'max:100',
            ],

            'remarks' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);
    }
}