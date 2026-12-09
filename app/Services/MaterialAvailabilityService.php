<?php

namespace App\Services;

use App\Enums\ProjectStage;
use App\Models\Inventory;
use App\Models\Material;
use App\Models\MaterialRequisition;
use App\Models\Project;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MaterialAvailabilityService
{
    // ==========================================
    // CONFIRM MATERIAL AVAILABILITY
    // ==========================================

    public function confirm(
        int $requisitionId,
        int $actorId,
        ?string $remarks = null
    ): MaterialRequisition {
        return DB::transaction(function () use (
            $requisitionId,
            $actorId,
            $remarks
        ) {
            $reference = MaterialRequisition::query()
                ->findOrFail($requisitionId);

            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($reference->project_id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisitionId);

            $this->ensureReviewable(
                $project,
                $requisition
            );

            // ==================================
            // RETRIEVE REQUISITION ITEMS
            // ==================================

            $items = $requisition->items()
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($items->isEmpty()) {
                $this->fail(
                    'This requisition contains no materials.'
                );
            }

            $materialIds = $items
                ->pluck('material_id')
                ->filter()
                ->unique()
                ->sort()
                ->values();

            // ==================================
            // RETRIEVE MATERIAL MASTER
            // ==================================

            $materials = Material::query()
                ->whereIn('id', $materialIds)
                ->get()
                ->keyBy('id');

            // ==================================
            // RETRIEVE INVENTORY BALANCES
            // ==================================

            $inventories = Inventory::query()
                ->whereIn('material_id', $materialIds)
                ->orderBy('material_id')
                ->lockForUpdate()
                ->get()
                ->keyBy('material_id');

            // Temporary stock pool prevents duplicate
            // material lines from counting stock twice.

            $stockPool = [];

            foreach ($inventories as $inventory) {
                $stockPool[$inventory->material_id] =
                    $inventory->available_quantity;
            }

            $allSatisfied = true;
            $anySatisfied = false;

            // ==================================
            // REVIEW EACH MATERIAL
            // ==================================

            foreach ($items as $item) {
                $requested = $item->requested_quantity;
                $allocated = $item->allocated_quantity;

                $remaining = bcsub(
                    $requested,
                    $allocated,
                    4
                );

                if (bccomp($remaining, '0', 4) < 0) {
                    $this->fail(
                        'Invalid requisition allocation balance.'
                    );
                }

                if (bccomp($allocated, '0', 4) > 0) {
                    $anySatisfied = true;
                }

                // ==================================
                // ALREADY ALLOCATED
                // ==================================

                if (bccomp($remaining, '0', 4) === 0) {
                    $item->update([
                        'available_quantity' => '0.0000',

                        'availability_status' => 'allocated',

                        'warehouse_remarks' =>
                            'Required quantity has been allocated.',
                    ]);

                    $anySatisfied = true;

                    continue;
                }

                // ==================================
                // MANUAL PROCUREMENT
                // ==================================

                if ($item->is_manual_pr) {
                    $item->update([
                        'available_quantity' => null,

                        'availability_status' =>
                            'manual_procurement',

                        'warehouse_remarks' =>
                            'Requires separate procurement processing.',
                    ]);

                    $allSatisfied = false;

                    continue;
                }

                // ==================================
                // MATERIAL VERIFICATION
                // ==================================

                $material = $materials->get(
                    $item->material_id
                );

                if (
                    !$item->is_verified ||
                    !$material ||
                    !$material->is_active ||
                    $material->requires_review
                ) {
                    $item->update([
                        'available_quantity' => null,

                        'availability_status' =>
                            'requires_review',

                        'warehouse_remarks' =>
                            $this->reviewMessage(
                                $item->validation_status
                            ),
                    ]);

                    $allSatisfied = false;

                    continue;
                }

                // ==================================
                // UNIT COMPATIBILITY
                // ==================================

                $requestedUnit = strtoupper(
                    trim((string) $item->unit)
                );

                $masterUnit = strtoupper(
                    trim((string) $material->unit)
                );

                if (
                    $requestedUnit === '' ||
                    $masterUnit === '' ||
                    $requestedUnit !== $masterUnit
                ) {
                    $item->update([
                        'available_quantity' => null,

                        'availability_status' =>
                            'requires_review',

                        'warehouse_remarks' =>
                            'Requested unit does not match '
                            .'the Material Master unit.',
                    ]);

                    $allSatisfied = false;

                    continue;
                }

                // ==================================
                // INVENTORY RECORD
                // ==================================

                $inventory = $inventories->get(
                    $item->material_id
                );

                if (!$inventory) {
                    $item->update([
                        'available_quantity' => null,

                        'availability_status' =>
                            'unavailable',

                        'warehouse_remarks' =>
                            'Inventory balance has not been recorded.',
                    ]);

                    $allSatisfied = false;

                    continue;
                }

                // ==================================
                // AVAILABLE STOCK
                // ==================================

                $available =
                    $stockPool[$item->material_id]
                    ?? '0.0000';

                if (bccomp($available, '0', 4) < 0) {
                    $this->fail(
                        'Invalid warehouse inventory balance.'
                    );
                }

                $assignable = bccomp(
                    $available,
                    $remaining,
                    4
                ) >= 0
                    ? $remaining
                    : $available;

                $shortage = bcsub(
                    $remaining,
                    $assignable,
                    4
                );

                // Reduce temporary stock only.
                // Actual inventory remains unchanged.

                $stockPool[$item->material_id] = bcsub(
                    $available,
                    $assignable,
                    4
                );

                // ==================================
                // DETERMINE ITEM AVAILABILITY
                // ==================================

                if (
                    bccomp($shortage, '0', 4) === 0
                ) {
                    $status = 'available';

                    $itemRemarks =
                        'Required quantity is available.';

                    $anySatisfied = true;

                } elseif (
                    bccomp(
                        bcadd($allocated, $assignable, 4),
                        '0',
                        4
                    ) > 0
                ) {
                    $status = 'partially_available';

                    $itemRemarks =
                        'Remaining shortage: '
                        .$this->formatQuantity($shortage)
                        .' '.$item->unit.'.';

                    $allSatisfied = false;
                    $anySatisfied = true;

                } else {
                    $status = 'unavailable';

                    $itemRemarks =
                        'No available warehouse stock.';

                    $allSatisfied = false;
                }

                // ==================================
                // SAVE ITEM REVIEW RESULTS
                // ==================================

                $item->update([
                    'available_quantity' => $assignable,

                    'availability_status' => $status,

                    'warehouse_remarks' => $itemRemarks,
                ]);
            }

            // ==================================
            // DETERMINE REQUISITION STATUS
            // ==================================

            $fullyAllocated = $items->every(
                fn ($item) => bccomp(
                    $item->allocated_quantity,
                    $item->requested_quantity,
                    4
                ) === 0
            );

            $hasUnresolvedItems = $items->contains(
                fn ($item) => in_array(
                    $item->availability_status,
                    [
                        'requires_review',
                        'manual_procurement',
                    ],
                    true
                )
            );

            if ($fullyAllocated) {
                $status = 'allocated';

            } elseif ($hasUnresolvedItems) {
                // Keep the requisition under review
                // until verification and procurement
                // requirements have been resolved.

                $status = 'under_review';

            } elseif ($allSatisfied) {
                $status = 'available';

            } elseif ($anySatisfied) {
                $status = 'partially_available';

            } else {
                $status = 'unavailable';
            }

            // ==================================
            // SAVE OFFICIAL WAREHOUSE REVIEW
            // ==================================

            $requisition->update([
                'status' => $status,

                'reviewed_by' => $actorId,

                'reviewed_at' => now(),

                'warehouse_remarks' =>
                    $remarks
                    ?? $requisition->warehouse_remarks,
            ]);

            app(ProjectLifecycleService::class)->synchronize($project, $actorId);

            return $requisition->refresh()->load([
                'items',
                'reviewer:id,name',
                'project',
            ]);

        }, 3);
    }

    // ==========================================
    // REQUISITION ELIGIBILITY
    // ==========================================

    private function ensureReviewable(
        Project $project,
        MaterialRequisition $requisition
    ): void {
        if ($project->isCompleted()) {
            $this->fail(
                'Completed projects cannot be reviewed.'
            );
        }

        if (
            $project->current_stage !==
            ProjectStage::MaterialRequisition
        ) {
            $this->fail(
                'The project is not at the '
                .'Material Requisition stage.'
            );
        }

        if ($requisition->submitted_at === null) {
            $this->fail(
                'This requisition has not been submitted.'
            );
        }

        if (!in_array(
            $requisition->status,
            [
                'under_review',
                'partially_available',
                'unavailable',
                'available',
            ],
            true
        )) {
            $this->fail(
                'This requisition is not eligible '
                .'for availability checking.'
            );
        }
    }

    // ==========================================
    // MATERIAL REVIEW MESSAGES
    // ==========================================

    private function reviewMessage(
        ?string $status
    ): string {
        return match ($status) {
            'pending_master' =>
                'Material is pending official Material Master verification.',

            'description_mismatch' =>
                'Material description requires verification.',

            'unit_mismatch' =>
                'Material unit requires verification.',

            'unknown_code' =>
                'Material code was not found in the Material Master.',

            'missing_code' =>
                'Material code must be provided.',

            'inactive' =>
                'Material is inactive in the Material Master.',

            'invalid_data' =>
                'Material information contains invalid data.',

            default =>
                'Material requires verification before stock allocation.',
        };
    }

    // ==========================================
    // QUANTITY FORMATTER
    // ==========================================

    private function formatQuantity(
        string $quantity
    ): string {
        if (!str_contains($quantity, '.')) {
            return $quantity;
        }

        return rtrim(
            rtrim($quantity, '0'),
            '.'
        );
    }

    // ==========================================
    // VALIDATION ERROR
    // ==========================================

    private function fail(string $message): never
    {
        throw ValidationException::withMessages([
            'requisition' => $message,
        ]);
    }
}