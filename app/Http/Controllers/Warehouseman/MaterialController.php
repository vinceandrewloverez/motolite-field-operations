<?php

namespace App\Http\Controllers\Warehouseman;

use App\Http\Controllers\Controller;
use App\Models\Material;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class MaterialController extends Controller
{
    // ==========================================
    // MATERIAL MASTER DIRECTORY
    // ==========================================

    public function index(Request $request)
    {
        $validated = $request->validate([
            'search' => ['nullable', 'string', 'max:255'],

            'status' => [
                'nullable',
                'in:all,active,inactive,verified,review',
            ],

            'material_type' => [
                'nullable', 'string', 'max:20',
            ],

            'material_group' => [
                'nullable', 'string', 'max:50',
            ],

            'per_page' => [
                'nullable', 'integer', 'in:25,50,100',
            ],
        ]);

        $search = trim($validated['search'] ?? '');
        $status = $validated['status'] ?? 'all';
        $type = $validated['material_type'] ?? '';
        $group = $validated['material_group'] ?? '';
        $perPage = $validated['per_page'] ?? 25;

        // ======================================
        // MATERIAL MASTER QUERY
        // ======================================

        $query = Material::query()
            ->withExists([
                'inventory',
                'requisitionItems',
            ]);

        if ($search !== '') {
            $query->search($search);
        }

        match ($status) {
            'active' => $query->active(),
            'inactive' => $query->inactive(),
            'verified' => $query->verified(),
            'review' => $query->requiresReview(),
            default => null,
        };

        if ($type !== '') {
            $query->where('material_type', $type);
        }

        if ($group !== '') {
            $query->where('material_group', $group);
        }

        $materials = $query
            ->orderByRaw("
                CASE
                    WHEN material_code REGEXP '^[0-9]+$'
                    THEN 0
                    ELSE 1
                END ASC
            ")
            ->orderByRaw("
                CASE
                    WHEN material_code REGEXP '^[0-9]+$'
                    THEN CAST(material_code AS DECIMAL(50,0))
                    ELSE NULL
                END ASC
            ")
            ->orderBy('material_code', 'asc')
            ->orderBy('id', 'asc')
            ->paginate($perPage)
            ->withQueryString();

        $materials->through(function (Material $material) {
            return [
                ...$material->toArray(),

                'status_label' =>
                    $material->status_label,

                'category' =>
                    $material->category,

                'has_inventory' =>
                    (bool) $material->inventory_exists,

                'has_requisitions' =>
                    (bool) $material->requisition_items_exists,
            ];
        });

        // ======================================
        // MATERIAL STATISTICS
        // ======================================

        $statistics = [
            'total' => Material::count(),

            'active' => Material::active()->count(),

            'inactive' => Material::inactive()->count(),

            'verified' => Material::verified()->count(),

            'requires_review' =>
                Material::requiresReview()->count(),
        ];

        // ======================================
        // FILTER OPTIONS
        // ======================================

        $materialTypes = Material::query()
            ->whereNotNull('material_type')
            ->where('material_type', '!=', '')
            ->distinct()
            ->orderBy('material_type')
            ->pluck('material_type');

        $materialGroups = Material::query()
            ->whereNotNull('material_group')
            ->where('material_group', '!=', '')
            ->select('material_group')
            ->selectRaw(
                'MAX(material_group_description) as description'
            )
            ->groupBy('material_group')
            ->orderBy('material_group')
            ->get();

        // ======================================
        // RENDER MATERIAL MASTER
        // ======================================

        return Inertia::render('warehouseman/materials', [
            'materials' => $materials,

            'statistics' => $statistics,

            'filters' => [
                'search' => $search,
                'status' => $status,
                'material_type' => $type,
                'material_group' => $group,
                'per_page' => $perPage,
            ],

            'options' => [
                'material_types' => $materialTypes,
                'material_groups' => $materialGroups,
                'units' => $this->units(),
            ],
        ]);
    }

    // ==========================================
    // VIEW MATERIAL DETAILS
    // ==========================================

    public function show(Material $material)
    {
        $material->load('inventory');

        $blockers = $material->deletionBlockers();

        return response()->json([
            'material' => [
                ...$material->toArray(),

                'status_label' =>
                    $material->status_label,

                'category' =>
                    $material->category,
            ],

            'permissions' => [
                'can_edit' => true,

                'can_edit_code' =>
                    empty($blockers),

                'can_edit_unit' =>
                    empty($blockers),

                'can_delete' =>
                    empty($blockers),

                'can_deactivate' =>
                    $material->is_active
                    && !$this->hasReservedStock($material),

                'can_reactivate' =>
                    !$material->is_active,

                'can_verify' =>
                    $material->is_active
                    && $material->requires_review,
            ],

            'deletion_blockers' => $blockers,
        ]);
    }

    // ==========================================
    // CREATE MATERIAL
    // ==========================================

    public function store(Request $request)
    {
        $validated = $this->validateMaterial($request);

        DB::transaction(function () use ($validated) {
            Material::create([
                'material_code' =>
                    $validated['material_code'],

                'description' =>
                    $validated['description'],

                'material_type' =>
                    $validated['material_type'] ?? null,

                'material_group' =>
                    $validated['material_group'] ?? null,

                'material_group_description' =>
                    $validated['material_group_description']
                    ?? null,

                'unit' =>
                    $validated['unit'],

                'is_active' =>
                    $validated['is_active'],

                // Newly registered materials require
                // verification before allocation.

                'requires_review' => true,

                'review_reason' =>
                    $validated['review_reason']
                    ?? 'Newly registered material requires verification.',

                'source' => 'MANUAL',

                'imported_at' => null,
            ]);
        }, 3);

        return back()->with(
            'success',
            'Material registered successfully.'
        );
    }

    // ==========================================
    // UPDATE MATERIAL
    // ==========================================

    public function update(
        Request $request,
        Material $material
    ) {
        $validated = $this->validateMaterial(
            $request,
            $material
        );

        DB::transaction(function () use (
            $material,
            $validated
        ) {
            $material = Material::query()
                ->lockForUpdate()
                ->findOrFail($material->id);

            $inventory = $material->inventory()
                ->lockForUpdate()
                ->first();

            $codeChanged =
                $material->material_code
                !== $validated['material_code'];

            $unitChanged =
                $material->unit
                !== $validated['unit'];

            $descriptionChanged =
                $material->description
                !== $validated['description'];

            // ==================================
            // PROTECT REFERENCED MATERIALS
            // ==================================

            if (
                ($codeChanged || $unitChanged)
                && !$material->canDelete()
            ) {
                throw ValidationException::withMessages([
                    'material_code' =>
                        'Material code and unit cannot be changed '
                        .'because this material is already '
                        .'referenced by existing records.',
                ]);
            }

            // ==================================
            // PROTECT RESERVED STOCK
            // ==================================

            if (
                !$validated['is_active']
                && $inventory
                && bccomp(
                    $inventory->reserved_quantity,
                    '0',
                    4
                ) > 0
            ) {
                throw ValidationException::withMessages([
                    'is_active' =>
                        'This material has reserved stock '
                        .'and cannot be deactivated.',
                ]);
            }

            // ==================================
            // MATERIAL REVIEW STATUS
            // ==================================

            $requiresReview =
                $material->requires_review
                || $validated['requires_review'];

            // Changes to material identity or
            // specifications require another review.

            if (
                $codeChanged
                || $unitChanged
                || $descriptionChanged
            ) {
                $requiresReview = true;
            }

            $reviewReason = $requiresReview
                ? (
                    $validated['review_reason']
                    ?? $material->review_reason
                    ?? 'Material information requires verification.'
                )
                : null;

            // ==================================
            // SAVE MATERIAL
            // ==================================

            $material->update([
                'material_code' =>
                    $validated['material_code'],

                'description' =>
                    $validated['description'],

                'material_type' =>
                    $validated['material_type'] ?? null,

                'material_group' =>
                    $validated['material_group'] ?? null,

                'material_group_description' =>
                    $validated['material_group_description']
                    ?? null,

                'unit' =>
                    $validated['unit'],

                'is_active' =>
                    $validated['is_active'],

                'requires_review' =>
                    $requiresReview,

                'review_reason' =>
                    $reviewReason,
            ]);
        }, 3);

        return back()->with(
            'success',
            'Material information updated successfully.'
        );
    }

    // ==========================================
    // DELETE MATERIAL
    // ==========================================

    public function destroy(Material $material)
    {
        DB::transaction(function () use ($material) {
            $material = Material::query()
                ->lockForUpdate()
                ->findOrFail($material->id);

            $blockers = $material->deletionBlockers();

            if (!empty($blockers)) {
                throw ValidationException::withMessages([
                    'material' =>
                        'This material cannot be deleted. '
                        .implode(' ', $blockers)
                        .' Deactivate it instead.',
                ]);
            }

            $material->delete();
        }, 3);

        return back()->with(
            'success',
            'Material deleted successfully.'
        );
    }

    // ==========================================
    // DEACTIVATE MATERIAL
    // ==========================================

    public function deactivate(Material $material)
    {
        DB::transaction(function () use ($material) {
            $material = Material::query()
                ->lockForUpdate()
                ->findOrFail($material->id);

            $inventory = $material->inventory()
                ->lockForUpdate()
                ->first();

            if (
                $inventory
                && bccomp(
                    $inventory->reserved_quantity,
                    '0',
                    4
                ) > 0
            ) {
                throw ValidationException::withMessages([
                    'material' =>
                        'This material has reserved stock. '
                        .'Resolve existing reservations '
                        .'before deactivation.',
                ]);
            }

            $material->update([
                'is_active' => false,
            ]);
        }, 3);

        return back()->with(
            'success',
            'Material deactivated successfully.'
        );
    }

    // ==========================================
    // REACTIVATE MATERIAL
    // ==========================================

    public function reactivate(Material $material)
    {
        DB::transaction(function () use ($material) {
            $material = Material::query()
                ->lockForUpdate()
                ->findOrFail($material->id);

            $material->update([
                'is_active' => true,
            ]);
        }, 3);

        return back()->with(
            'success',
            'Material reactivated successfully.'
        );
    }

    // ==========================================
    // VERIFY MATERIAL
    // ==========================================

    public function verify(
        Request $request,
        Material $material
    ) {
        $request->validate([
            'confirmed' => [
                'required',
                'accepted',
            ],
        ]);

        DB::transaction(function () use ($material) {
            $material = Material::query()
                ->lockForUpdate()
                ->findOrFail($material->id);

            if (!$material->is_active) {
                throw ValidationException::withMessages([
                    'material' =>
                        'Inactive materials cannot be verified.',
                ]);
            }

            if (
                trim($material->material_code ?? '') === ''
                || trim($material->description ?? '') === ''
                || trim($material->unit ?? '') === ''
            ) {
                throw ValidationException::withMessages([
                    'material' =>
                        'Complete the required material '
                        .'information before verification.',
                ]);
            }

            $material->update([
                'requires_review' => false,
                'review_reason' => null,
            ]);
        }, 3);

        return back()->with(
            'success',
            'Material verified successfully.'
        );
    }

    // ==========================================
    // REQUEST VALIDATION
    // ==========================================

    private function validateMaterial(
        Request $request,
        ?Material $material = null
    ): array {
        $request->merge([
            'material_code' => strtoupper(
                trim((string) $request->input(
                    'material_code',
                    ''
                ))
            ),

            'description' => trim(
                (string) $request->input(
                    'description',
                    ''
                )
            ),

            'unit' => strtoupper(
                trim((string) $request->input(
                    'unit',
                    ''
                ))
            ),
        ]);

        $uniqueCode = Rule::unique(
            'materials',
            'material_code'
        );

        if ($material) {
            $uniqueCode->ignore($material->id);
        }

        // Validation limits match the actual
        // MySQL materials table.

        return $request->validate([
            'material_code' => [
                'required',
                'string',
                'max:50',
                'not_in:MANUAL PR',
                $uniqueCode,
            ],

            'description' => [
                'required',
                'string',
                'max:1000',
            ],

            'material_type' => [
                'nullable',
                'string',
                'max:20',
            ],

            'material_group' => [
                'nullable',
                'string',
                'max:50',
            ],

            'material_group_description' => [
                'nullable',
                'string',
                'max:255',
            ],

            'unit' => [
                'required',
                'string',
                'max:20',
                Rule::in($this->units()),
            ],

            'is_active' => [
                'required',
                'boolean',
            ],

            'requires_review' => [
                'required',
                'boolean',
            ],

            'review_reason' => [
                'nullable',
                'string',
                'max:1000',
            ],
        ]);
    }

    // ==========================================
    // RESERVED STOCK CHECK
    // ==========================================

    private function units(): array
    {
        return Material::query()
            ->whereNotNull('unit')
            ->where('unit', '!=', '')
            ->distinct()
            ->orderBy('unit')
            ->pluck('unit')
            ->all();
    }

    private function hasReservedStock(
        Material $material
    ): bool {
        return $material->inventory()
            ->where('reserved_quantity', '>', 0)
            ->exists();
    }
}