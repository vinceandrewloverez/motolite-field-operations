<?php

namespace App\Services;

use App\Enums\ProjectStage;
use App\Models\Inventory;
use App\Models\Project;
use App\Models\MaterialAllocation;
use App\Models\MaterialRequisition;
use App\Models\MaterialRequisitionItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class MaterialAllocationService
{
    public function __construct(
        private InventoryService $inventoryService
    ) {}

    // ==========================================
    // ALLOCATE ENTIRE REQUISITION
    // ==========================================

    public function allocateRequisition(
        int $requisitionId,
        int $actorId,
        ?string $remarks = null
    ): MaterialRequisition {
        return DB::transaction(function () use (
            $requisitionId,
            $actorId,
            $remarks
        ) {
            $reference = MaterialRequisition::findOrFail(
                $requisitionId
            );

            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($reference->project_id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisitionId);

            $this->ensureAllocatable(
                $project,
                $requisition
            );

            $items = $requisition->items()
                ->orderBy('id')
                ->lockForUpdate()
                ->get();

            if ($items->isEmpty()) {
                $this->fail(
                    'This requisition contains no materials.'
                );
            }

            // Combine duplicate material requirements.

            $requirements = [];

            foreach ($items as $item) {
                $remaining = $this->remainingRequested($item);

                if (bccomp($remaining, '0', 4) === 0) {
                    continue;
                }

                $this->ensureEligibleItem($item);

                $requirements[$item->material_id] = bcadd(
                    $requirements[$item->material_id] ?? '0',
                    $remaining,
                    4
                );
            }

            if (empty($requirements)) {
                $this->fail(
                    'All requested materials are already allocated.'
                );
            }

            // Lock inventory records in a consistent order.

            $inventories = Inventory::query()
                ->whereIn(
                    'material_id',
                    array_keys($requirements)
                )
                ->orderBy('material_id')
                ->lockForUpdate()
                ->get()
                ->keyBy('material_id');

            // Revalidate all stock before allocation.

            foreach ($requirements as $materialId => $quantity) {
                $inventory = $inventories->get($materialId);

                if (!$inventory) {
                    $this->fail(
                        'One or more materials have no inventory record.'
                    );
                }

                $this->ensureUsableInventory($inventory);

                if (
                    bccomp(
                        $inventory->available_quantity,
                        $quantity,
                        4
                    ) < 0
                ) {
                    $this->fail(
                        'Insufficient stock for '
                        .$inventory->material->material_code
                        .'. Recheck availability.'
                    );
                }
            }

            // Allocate all remaining requested quantities.

            foreach ($items as $item) {
                $remaining = $this->remainingRequested($item);

                if (bccomp($remaining, '0', 4) === 0) {
                    continue;
                }

                $inventory = Inventory::query()
                    ->where('material_id', $item->material_id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $this->reserveItem(
                    requisition: $requisition,
                    item: $item,
                    inventory: $inventory,
                    quantity: $remaining,
                    actorId: $actorId,
                    remarks: $remarks
                );
            }

            $this->syncRequisition($requisition);

            $requisition->refresh();

            if ($requisition->status !== 'allocated') {
                $this->fail(
                    'Material allocation could not be completed.'
                );
            }

            return $requisition->load([
                'items.allocations',
                'project',
            ]);
        }, 3);
    }

    // ==========================================
    // ALLOCATE INDIVIDUAL MATERIAL
    // ==========================================

    public function allocate(
        int $itemId,
        string $quantity,
        int $actorId,
        ?string $remarks = null
    ): MaterialAllocation {
        $quantity = $this->normalizeQuantity($quantity);

        return DB::transaction(function () use (
            $itemId,
            $quantity,
            $actorId,
            $remarks
        ) {
            [$project, $requisition, $item] =
                $this->lockContext($itemId);

            $this->ensureAllocatable(
                $project,
                $requisition
            );

            $this->ensureEligibleItem($item);

            $inventory = Inventory::query()
                ->where('material_id', $item->material_id)
                ->lockForUpdate()
                ->first();

            if (!$inventory) {
                $this->fail(
                    'No inventory record exists for this material.'
                );
            }

            $allocation = $this->reserveItem(
                requisition: $requisition,
                item: $item,
                inventory: $inventory,
                quantity: $quantity,
                actorId: $actorId,
                remarks: $remarks
            );

            $this->syncRequisition($requisition);

            return $allocation->refresh();
        }, 3);
    }

    // ==========================================
    // RESERVE MATERIAL
    // ==========================================

    private function reserveItem(
        MaterialRequisition $requisition,
        MaterialRequisitionItem $item,
        Inventory $inventory,
        string $quantity,
        int $actorId,
        ?string $remarks = null
    ): MaterialAllocation {
        $quantity = $this->normalizeQuantity($quantity);

        $this->ensureEligibleItem($item);
        $this->ensureUsableInventory($inventory);

        if (
            (int) $inventory->material_id !==
            (int) $item->material_id
        ) {
            $this->fail(
                'Inventory material does not match the requisition.'
            );
        }

        $requestedUnit = strtoupper(
            trim((string) $item->unit)
        );

        $masterUnit = strtoupper(
            trim((string) $inventory->material->unit)
        );

        if (
            $requestedUnit === '' ||
            $masterUnit === '' ||
            $requestedUnit !== $masterUnit
        ) {
            $this->fail(
                'Unit mismatch for '
                .$item->material_code
                .'. Resolve the unit before allocation.'
            );
        }

        if (
            bccomp(
                $quantity,
                $this->remainingRequested($item),
                4
            ) > 0
        ) {
            $this->fail(
                'Allocation exceeds the remaining requested quantity.'
            );
        }

        if (
            bccomp(
                $inventory->available_quantity,
                $quantity,
                4
            ) < 0
        ) {
            $this->fail(
                'Insufficient available warehouse stock.'
            );
        }

        // Create allocation record.

        $allocation = MaterialAllocation::create([
            'allocation_code' => 'MA-'.Str::ulid(),

            'material_requisition_item_id' => $item->id,

            'inventory_id' => $inventory->id,

            'allocated_quantity' => $quantity,

            'released_quantity' => '0.0000',

            'cancelled_quantity' => '0.0000',

            'status' => 'reserved',

            'allocated_by' => $actorId,

            'allocated_at' => now(),

            'remarks' => $remarks,
        ]);

        $allocation->update([
            'allocation_code' => sprintf(
                'MA-%06d',
                $allocation->id
            ),
        ]);

        // Reserve inventory and record stock movement.

        $this->inventoryService->recordAllocationMovement(
            inventory: $inventory,
            type: 'reservation',
            quantity: $quantity,
            actorId: $actorId,
            requisitionId: $requisition->id,
            requisitionItemId: $item->id,
            reference: $allocation->allocation_code,
            remarks: $remarks
        );

        // Update requisition item.

        $allocated = bcadd(
            $item->allocated_quantity,
            $quantity,
            4
        );

        $updates = [
            'allocated_quantity' => $allocated,
        ];

        if (
            bccomp(
                $allocated,
                $item->requested_quantity,
                4
            ) === 0
        ) {
            $updates['availability_status'] = 'allocated';
            $updates['available_quantity'] = '0.0000';
        }

        $item->update($updates);

        return $allocation->refresh();
    }

    // ==========================================
    // RELEASE RESERVED MATERIAL
    // ==========================================

    public function release(
        int $allocationId,
        string $quantity,
        int $actorId,
        ?string $remarks = null
    ): MaterialAllocation {
        $quantity = $this->normalizeQuantity($quantity);

        return DB::transaction(function () use (
            $allocationId,
            $quantity,
            $actorId,
            $remarks
        ) {
            [
                $project,
                $requisition,
                $item,
                $allocation,
                $inventory,
            ] = $this->lockAllocationContext($allocationId);

            if (
                $requisition->status === 'cancelled' ||
                $project->isCompleted()
            ) {
                $this->fail(
                    'Materials cannot be released for this requisition.'
                );
            }

            if ($project->isOnHold()) {
                $this->fail(
                    'Resolve the project hold before releasing materials.'
                );
            }

            if ($requisition->status !== 'allocated') {
                $this->fail(
                    'Complete the requisition allocation first.'
                );
            }

            if (!$allocation->canRelease($quantity)) {
                $this->fail(
                    'Release exceeds remaining reserved stock.'
                );
            }

            $this->inventoryService->recordAllocationMovement(
                inventory: $inventory,
                type: 'material_release',
                quantity: $quantity,
                actorId: $actorId,
                requisitionId: $requisition->id,
                requisitionItemId: $item->id,
                reference: $allocation->allocation_code,
                remarks: $remarks
            );

            $allocation->released_quantity = bcadd(
                $allocation->released_quantity,
                $quantity,
                4
            );

            $allocation->released_by = $actorId;
            $allocation->released_at = now();

            $allocation->status =
                $allocation->determineStatus();

            $allocation->save();

            app(ProjectLifecycleService::class)->synchronize($project, $actorId, true);

            return $allocation->refresh();
        }, 3);
    }

    // ==========================================
    // CANCEL RESERVED MATERIAL
    // ==========================================

    public function cancel(
        int $allocationId,
        string $quantity,
        int $actorId,
        string $reason
    ): MaterialAllocation {
        $quantity = $this->normalizeQuantity($quantity);

        if (trim($reason) === '') {
            throw ValidationException::withMessages([
                'reason' => 'A cancellation reason is required.',
            ]);
        }

        return DB::transaction(function () use (
            $allocationId,
            $quantity,
            $actorId,
            $reason
        ) {
            [
                $project,
                $requisition,
                $item,
                $allocation,
                $inventory,
            ] = $this->lockAllocationContext($allocationId);

            if (
                $project->isCompleted() ||
                $requisition->status === 'cancelled'
            ) {
                $this->fail(
                    'This allocation cannot be cancelled.'
                );
            }

            if (
                $project->current_stage !==
                ProjectStage::MaterialRequisition
            ) {
                $this->fail(
                    'Allocation cancellation requires lifecycle review.'
                );
            }

            if (!$allocation->canCancel($quantity)) {
                $this->fail(
                    'Cancellation exceeds remaining reserved stock.'
                );
            }

            if (
                bccomp(
                    $item->allocated_quantity,
                    $quantity,
                    4
                ) < 0
            ) {
                $this->fail(
                    'Requisition allocation balance is inconsistent.'
                );
            }

            // Restore reserved stock to available stock.

            $this->inventoryService->recordAllocationMovement(
                inventory: $inventory,
                type: 'reservation_cancellation',
                quantity: $quantity,
                actorId: $actorId,
                requisitionId: $requisition->id,
                requisitionItemId: $item->id,
                reference: $allocation->allocation_code,
                remarks: $reason
            );

            $allocation->cancelled_quantity = bcadd(
                $allocation->cancelled_quantity,
                $quantity,
                4
            );

            $allocation->cancelled_by = $actorId;
            $allocation->cancelled_at = now();
            $allocation->cancellation_reason = $reason;

            $allocation->status =
                $allocation->determineStatus();

            $allocation->save();

            $item->update([
                'allocated_quantity' => bcsub(
                    $item->allocated_quantity,
                    $quantity,
                    4
                ),

                'available_quantity' => null,
                'availability_status' => 'pending',
            ]);

            // Require a new availability check.

            $requisition->update([
                'status' => 'under_review',
                'allocated_at' => null,
            ]);

            app(ProjectLifecycleService::class)->synchronize($project, $actorId);

            return $allocation->refresh();
        }, 3);
    }

    // ==========================================
    // SYNCHRONIZE REQUISITION STATUS
    // ==========================================

    private function syncRequisition(
        MaterialRequisition $requisition
    ): void {
        $items = $requisition->items()
            ->lockForUpdate()
            ->get();

        $fullyAllocated =
            $items->isNotEmpty()
            && $items->every(
                fn ($item) => bccomp(
                    $item->allocated_quantity,
                    $item->requested_quantity,
                    4
                ) === 0
            );

        if ($fullyAllocated) {
            $requisition->update([
                'status' => 'allocated',

                'allocated_at' =>
                    $requisition->allocated_at ?? now(),
            ]);
        }
    }

    // ==========================================
    // VALIDATE REQUISITION
    // ==========================================

    private function ensureAllocatable(
        Project $project,
        MaterialRequisition $requisition
    ): void {
        if ($project->isCompleted()) {
            $this->fail(
                'Completed projects cannot receive allocations.'
            );
        }

        if (
            $project->current_stage !==
            ProjectStage::MaterialRequisition
        ) {
            $this->fail(
                'The project is not at the Material Requisition stage.'
            );
        }

        if (
            $requisition->submitted_at === null ||
            $requisition->status !== 'available'
        ) {
            $this->fail(
                'Confirm material availability before allocation.'
            );
        }
    }

    // ==========================================
    // VALIDATE MATERIAL
    // ==========================================

    private function ensureEligibleItem(
        MaterialRequisitionItem $item
    ): void {
        if (
            !$item->is_verified ||
            $item->is_manual_pr ||
            !$item->material_id
        ) {
            $this->fail(
                ($item->material_code ?? 'Unknown material')
                .' is not eligible for allocation.'
            );
        }
    }

    private function ensureUsableInventory(
        Inventory $inventory
    ): void {
        $material = $inventory->material;

        if (
            !$material ||
            !$material->is_active ||
            $material->requires_review
        ) {
            $this->fail(
                'Material is inactive or requires verification.'
            );
        }
    }

    // ==========================================
    // REMAINING REQUESTED QUANTITY
    // ==========================================

    private function remainingRequested(
        MaterialRequisitionItem $item
    ): string {
        $remaining = bcsub(
            $item->requested_quantity,
            $item->allocated_quantity,
            4
        );

        if (bccomp($remaining, '0', 4) < 0) {
            $this->fail(
                'Invalid requisition allocation balance.'
            );
        }

        return $remaining;
    }

    // ==========================================
    // LOCK REQUISITION CONTEXT
    // ==========================================

    private function lockContext(int $itemId): array
    {
        $reference = MaterialRequisitionItem::findOrFail(
            $itemId
        );

        $parent = MaterialRequisition::findOrFail(
            $reference->material_requisition_id
        );

        $project = Project::query()
            ->lockForUpdate()
            ->findOrFail($parent->project_id);

        $requisition = MaterialRequisition::query()
            ->where('project_id', $project->id)
            ->lockForUpdate()
            ->findOrFail($parent->id);

        $item = MaterialRequisitionItem::query()
            ->where(
                'material_requisition_id',
                $requisition->id
            )
            ->lockForUpdate()
            ->findOrFail($itemId);

        return [
            $project,
            $requisition,
            $item,
        ];
    }

    // ==========================================
    // LOCK ALLOCATION CONTEXT
    // ==========================================

    private function lockAllocationContext(
        int $allocationId
    ): array {
        $reference = MaterialAllocation::findOrFail(
            $allocationId
        );

        [$project, $requisition, $item] =
            $this->lockContext(
                $reference->material_requisition_item_id
            );

        $inventory = Inventory::query()
            ->lockForUpdate()
            ->findOrFail($reference->inventory_id);

        $allocation = MaterialAllocation::query()
            ->where(
                'material_requisition_item_id',
                $item->id
            )
            ->where('inventory_id', $inventory->id)
            ->lockForUpdate()
            ->findOrFail($allocationId);

        return [
            $project,
            $requisition,
            $item,
            $allocation,
            $inventory,
        ];
    }

    // ==========================================
    // QUANTITY VALIDATION
    // ==========================================

    private function normalizeQuantity(
        string $quantity
    ): string {
        $quantity = trim($quantity);

        if (
            !preg_match(
                '/^\d{1,11}(?:\.\d{1,4})?$/',
                $quantity
            ) ||
            bccomp($quantity, '0', 4) <= 0
        ) {
            $this->fail(
                'Enter a positive quantity with up to four decimal places.'
            );
        }

        return bcadd($quantity, '0', 4);
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages([
            'quantity' => $message,
        ]);
    }
}