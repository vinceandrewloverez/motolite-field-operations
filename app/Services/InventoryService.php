<?php

namespace App\Services;

use App\Models\Inventory;
use App\Models\Material;
use App\Models\StockMovement;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class InventoryService
{
    // ==========================================
    // INITIALIZE INVENTORY RECORD
    // ==========================================

    public function initializeInventory(
        int $materialId,
        int $actorId,
        array $details = []
    ): Inventory {
        return DB::transaction(function () use (
            $materialId,
            $actorId,
            $details
        ) {
            $material = Material::query()
                ->lockForUpdate()
                ->findOrFail($materialId);

            $this->ensureUsableMaterial($material);

            if (
                Inventory::where(
                    'material_id',
                    $materialId
                )->exists()
            ) {
                throw ValidationException::withMessages([
                    'material_id' =>
                        'An inventory record already exists.',
                ]);
            }

            $reorderLevel = $details['reorder_level'] ?? null;

            if ($reorderLevel !== null) {
                $reorderLevel = $this->normalizeQuantity(
                    (string) $reorderLevel,
                    true
                );
            }

            return Inventory::create([
                'material_id' => $materialId,

                'on_hand_quantity' => '0.0000',

                'reserved_quantity' => '0.0000',

                'reorder_level' => $reorderLevel,

                'storage_location' =>
                    $details['storage_location'] ?? null,

                'remarks' =>
                    $details['remarks'] ?? null,

                'updated_by' => $actorId,
            ]);
        }, 3);
    }

    // ==========================================
    // STOCK IN
    // ==========================================

    public function stockIn(
        int $inventoryId,
        string $quantity,
        int $actorId,
        ?string $reference = null,
        ?string $remarks = null
    ): StockMovement {
        return $this->processMovement(
            inventoryId: $inventoryId,
            type: 'stock_in',
            quantity: $quantity,
            actorId: $actorId,
            reference: $reference,
            remarks: $remarks
        );
    }

    // ==========================================
    // STOCK OUT
    // ==========================================

    public function stockOut(
        int $inventoryId,
        string $quantity,
        int $actorId,
        ?string $reference = null,
        ?string $remarks = null
    ): StockMovement {
        return $this->processMovement(
            inventoryId: $inventoryId,
            type: 'stock_out',
            quantity: $quantity,
            actorId: $actorId,
            reference: $reference,
            remarks: $remarks
        );
    }

    // ==========================================
    // PHYSICAL STOCK ADJUSTMENT
    // ==========================================

    public function adjustStock(
        int $inventoryId,
        string $actualQuantity,
        int $actorId,
        string $remarks,
        ?string $reference = null
    ): ?StockMovement {
        $actualQuantity = $this->normalizeQuantity(
            $actualQuantity,
            true
        );

        if (trim($remarks) === '') {
            throw ValidationException::withMessages([
                'remarks' =>
                    'An adjustment reason is required.',
            ]);
        }

        return DB::transaction(function () use (
            $inventoryId,
            $actualQuantity,
            $actorId,
            $remarks,
            $reference
        ) {
            $inventory = Inventory::query()
                ->lockForUpdate()
                ->findOrFail($inventoryId);

            if (
                bccomp(
                    $actualQuantity,
                    $inventory->reserved_quantity,
                    4
                ) < 0
            ) {
                throw ValidationException::withMessages([
                    'quantity' =>
                        'Actual stock cannot be lower '
                        .'than reserved stock. Resolve '
                        .'existing reservations first.',
                ]);
            }

            $difference = bcsub(
                $actualQuantity,
                $inventory->on_hand_quantity,
                4
            );

            if (bccomp($difference, '0', 4) === 0) {
                $inventory->update([
                    'last_counted_at' => now(),
                    'updated_by' => $actorId,
                ]);

                return null;
            }

            $increase = bccomp(
                $difference,
                '0',
                4
            ) > 0;

            $quantity = $increase
                ? $difference
                : bcsub('0', $difference, 4);

            $movement = $this->applyMovement(
                inventory: $inventory,
                type: $increase
                    ? 'adjustment_in'
                    : 'adjustment_out',
                quantity: $quantity,
                actorId: $actorId,
                reference: $reference,
                remarks: $remarks
            );

            $inventory->update([
                'last_counted_at' => now(),
            ]);

            return $movement;
        }, 3);
    }

    // ==========================================
    // PROCESS STANDARD STOCK MOVEMENT
    // ==========================================

    private function processMovement(
        int $inventoryId,
        string $type,
        string $quantity,
        int $actorId,
        ?string $reference = null,
        ?string $remarks = null
    ): StockMovement {
        $quantity = $this->normalizeQuantity($quantity);

        return DB::transaction(function () use (
            $inventoryId,
            $type,
            $quantity,
            $actorId,
            $reference,
            $remarks
        ) {
            $inventory = Inventory::query()
                ->lockForUpdate()
                ->findOrFail($inventoryId);

            return $this->applyMovement(
                inventory: $inventory,
                type: $type,
                quantity: $quantity,
                actorId: $actorId,
                reference: $reference,
                remarks: $remarks
            );
        }, 3);
    }

    // ==========================================
    // APPLY MOVEMENT TO LOCKED INVENTORY
    // ==========================================

    private function applyMovement(
        Inventory $inventory,
        string $type,
        string $quantity,
        int $actorId,
        ?string $reference = null,
        ?string $remarks = null,
        ?int $requisitionId = null,
        ?int $requisitionItemId = null
    ): StockMovement {
        $quantity = $this->normalizeQuantity($quantity);

        $onHandBefore = $inventory->on_hand_quantity;
        $reservedBefore = $inventory->reserved_quantity;

        $onHandAfter = $onHandBefore;
        $reservedAfter = $reservedBefore;

        // ======================================
        // CALCULATE NEW BALANCES
        // ======================================

        switch ($type) {
            case 'stock_in':
            case 'adjustment_in':
            case 'material_return':

                $onHandAfter = bcadd(
                    $onHandBefore,
                    $quantity,
                    4
                );

                break;

            case 'stock_out':
            case 'adjustment_out':

                $onHandAfter = bcsub(
                    $onHandBefore,
                    $quantity,
                    4
                );

                break;

            case 'reservation':

                $reservedAfter = bcadd(
                    $reservedBefore,
                    $quantity,
                    4
                );

                break;

            case 'reservation_cancellation':

                $reservedAfter = bcsub(
                    $reservedBefore,
                    $quantity,
                    4
                );

                break;

            case 'material_release':

                $onHandAfter = bcsub(
                    $onHandBefore,
                    $quantity,
                    4
                );

                $reservedAfter = bcsub(
                    $reservedBefore,
                    $quantity,
                    4
                );

                break;

            default:

                throw ValidationException::withMessages([
                    'movement_type' =>
                        'Invalid stock movement type.',
                ]);
        }

        // ======================================
        // VALIDATE NEW BALANCES
        // ======================================

        $this->ensureValidBalances(
            $onHandAfter,
            $reservedAfter
        );

        // ======================================
        // UPDATE INVENTORY
        // ======================================

        $updates = [
            'on_hand_quantity' => $onHandAfter,
            'reserved_quantity' => $reservedAfter,
            'updated_by' => $actorId,
        ];

        if (
            bccomp(
                $onHandAfter,
                $onHandBefore,
                4
            ) > 0
        ) {
            $updates['last_stock_in_at'] = now();
        }

        if (
            bccomp(
                $onHandAfter,
                $onHandBefore,
                4
            ) < 0
        ) {
            $updates['last_stock_out_at'] = now();
        }

        $inventory->update($updates);

        // ======================================
        // RECORD TRANSACTION HISTORY
        // ======================================

        $movement = StockMovement::create([
            'movement_code' =>
                'SM-' . Str::ulid(),

            'inventory_id' => $inventory->id,

            'material_requisition_id' =>
                $requisitionId,

            'material_requisition_item_id' =>
                $requisitionItemId,

            'movement_type' => $type,

            'quantity' => $quantity,

            'on_hand_before' => $onHandBefore,

            'on_hand_after' => $onHandAfter,

            'reserved_before' => $reservedBefore,

            'reserved_after' => $reservedAfter,

            'reference_number' => $reference,

            'remarks' => $remarks,

            'performed_by' => $actorId,

            'performed_at' => now(),
        ]);

        $movement->update([
            'movement_code' => sprintf(
                'SM-%06d',
                $movement->id
            ),
        ]);

        return $movement;
    }

    public function recordAllocationMovement(
    Inventory $inventory,
    string $type,
    string $quantity,
    int $actorId,
    int $requisitionId,
    int $requisitionItemId,
    string $reference,
    ?string $remarks = null
): StockMovement {
    if (DB::transactionLevel() === 0) {
        throw new \LogicException(
            'Allocation movements require a database transaction.'
        );
    }

    if (!in_array($type, [
        'reservation',
        'reservation_cancellation',
        'material_release',
    ], true)) {
        throw ValidationException::withMessages([
            'movement_type' => 'Invalid allocation movement.',
        ]);
    }

    $inventory = Inventory::query()
        ->lockForUpdate()
        ->findOrFail($inventory->id);

    if ($type === 'reservation') {
        $this->ensureUsableMaterial(
            $inventory->material()->firstOrFail()
        );
    }

    return $this->applyMovement(
        inventory: $inventory,
        type: $type,
        quantity: $quantity,
        actorId: $actorId,
        reference: $reference,
        remarks: $remarks,
        requisitionId: $requisitionId,
        requisitionItemId: $requisitionItemId
    );
}

    // ==========================================
    // MATERIAL ELIGIBILITY
    // ==========================================

    private function ensureUsableMaterial(
        Material $material
    ): void {
        if (
            !$material->is_active ||
            $material->requires_review
        ) {
            throw ValidationException::withMessages([
                'material_id' =>
                    'This material is inactive or '
                    .'requires Material Master review.',
            ]);
        }
    }

    // ==========================================
    // VALIDATE STOCK BALANCES
    // ==========================================

    private function ensureValidBalances(
        string $onHand,
        string $reserved
    ): void {
        if (bccomp($onHand, '0', 4) < 0) {
            throw ValidationException::withMessages([
                'quantity' =>
                    'Insufficient physical stock.',
            ]);
        }

        if (bccomp($reserved, '0', 4) < 0) {
            throw ValidationException::withMessages([
                'quantity' =>
                    'Insufficient reserved stock.',
            ]);
        }

        if (bccomp($reserved, $onHand, 4) > 0) {
            throw ValidationException::withMessages([
                'quantity' =>
                    'Insufficient available stock. '
                    .'Reserved materials cannot be '
                    .'used for ordinary stock out.',
            ]);
        }

        if (
            bccomp(
                $onHand,
                '99999999999.9999',
                4
            ) > 0
        ) {
            throw ValidationException::withMessages([
                'quantity' =>
                    'Maximum inventory quantity exceeded.',
            ]);
        }
    }

    // ==========================================
    // DECIMAL QUANTITY VALIDATION
    // ==========================================

    private function normalizeQuantity(
        string $quantity,
        bool $allowZero = false
    ): string {
        $quantity = trim($quantity);

        if (!preg_match(
            '/^\d{1,11}(?:\.\d{1,4})?$/',
            $quantity
        )) {
            throw ValidationException::withMessages([
                'quantity' =>
                    'Enter a valid quantity with '
                    .'up to four decimal places.',
            ]);
        }

        $normalized = bcadd(
            $quantity,
            '0',
            4
        );

        if (
            !$allowZero &&
            bccomp($normalized, '0', 4) <= 0
        ) {
            throw ValidationException::withMessages([
                'quantity' =>
                    'Quantity must be greater than zero.',
            ]);
        }

        return $normalized;
    }
} 