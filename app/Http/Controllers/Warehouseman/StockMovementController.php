<?php

namespace App\Http\Controllers\Warehouseman;

use App\Http\Controllers\Controller;
use App\Models\StockMovement;
use Inertia\Inertia;
use Inertia\Response;

class StockMovementController extends Controller
{
    public function index(): Response
    {
        $movements = StockMovement::query()
            ->with([
                'inventory.material',
                'requisition.project',
                'performer:id,name',
            ])
            ->orderByDesc('performed_at')
            ->orderByDesc('id')
            ->get()
            ->map(function (StockMovement $movement) {
                $material = $movement->inventory?->material;
                $project = $movement->requisition?->project;

                $movementType = match ($movement->movement_type) {
                    'adjustment_in',
                    'adjustment_out' => 'adjustment',
                    'material_release' => 'release',
                    'material_return' => 'return',
                    'reservation_cancellation' => 'cancellation',
                    default => $movement->movement_type,
                };

                return [
                    'id' => $movement->id,
                    'movement_code' => $movement->movement_code,
                    'movement_type' => $movementType,
                    'movement_label' => $movement->movement_label,

                    'material_code' => $material?->material_code ?? '—',
                    'material_description' => $material?->description ?? '—',
                    'unit' => $material?->unit ?? '—',

                    'quantity' => $movement->quantity,

                    'on_hand_before' => $movement->on_hand_before,
                    'on_hand_after' => $movement->on_hand_after,

                    'reserved_before' => $movement->reserved_before,
                    'reserved_after' => $movement->reserved_after,

                    'available_before' => $movement->available_before,
                    'available_after' => $movement->available_after,

                    'reference_number' => $movement->reference_number
                        ?? $movement->requisition?->requisition_code,

                    'project' => $project
                        ? trim(implode(' ', array_filter([
                            $project->client_name,
                            $project->client_branch,
                        ])))
                        : null,

                    'remarks' => $movement->remarks,

                    'performed_at' => $movement->performed_at
                        ?->toIso8601String(),

                    'performer' => $movement->performer
                        ? [
                            'id' => $movement->performer->id,
                            'name' => $movement->performer->name,
                        ]
                        : null,
                ];
            })
            ->values();

        return Inertia::render(
            'warehouseman/stock-movements',
            [
                'movements' => $movements,
            ]
        );
    }
}
