<?php

namespace App\Services;

use App\Enums\ProjectStage;
use App\Models\MaterialRequisition;
use App\Models\Project;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MaterialRevalidationService
{
    public function __construct(
        private MaterialValidationService $validationService
    ) {}

    // ==========================================
    // REVALIDATE MATERIAL REQUISITION
    // ==========================================

    public function revalidate(
        int $requisitionId
    ): array {
        return DB::transaction(function () use (
            $requisitionId
        ) {
            $reference = MaterialRequisition::query()
                ->findOrFail($requisitionId);

            $project = Project::query()
                ->lockForUpdate()
                ->findOrFail($reference->project_id);

            $requisition = MaterialRequisition::query()
                ->lockForUpdate()
                ->findOrFail($requisitionId);

            $this->ensureRevalidatable(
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

            $eligibleItems = $items->filter(
                fn ($item) => bccomp(
                    $item->allocated_quantity ?? '0',
                    '0',
                    4
                ) === 0
            )->values();

            // ==================================
            // PREPARE VALIDATION INPUT
            // ==================================

            $validationInput = $eligibleItems
                ->map(fn ($item) => [
                    'id' => $item->id,

                    'material_code' =>
                        $item->material_code,

                    'description' =>
                        $item->description,

                    'quantity' =>
                        $item->requested_quantity,

                    'unit' =>
                        $item->unit,
                ])
                ->all();

            // Reuse the existing Material
            // Validation Service.

            $results = $this->validationService
                ->validateItems($validationInput);

            $resultsById = collect($results)
                ->keyBy('id');

            // ==================================
            // REVALIDATION SUMMARY
            // ==================================

            $summary = [
                'total' => $items->count(),
                'revalidated' => 0,
                'verified' => 0,
                'newly_verified' => 0,
                'requires_review' => 0,
                'manual_procurement' => 0,
                'skipped_allocated' => 0,
            ];

            // ==================================
            // UPDATE REQUISITION ITEMS
            // ==================================

            foreach ($items as $item) {

                // Protect existing allocations.

                if (
                    bccomp(
                        $item->allocated_quantity ?? '0',
                        '0',
                        4
                    ) > 0
                ) {
                    $summary['skipped_allocated']++;

                    continue;
                }

                $result = $resultsById->get(
                    $item->id
                );

                if (!$result) {
                    $this->fail(
                        'Unable to retrieve material validation result.'
                    );
                }

                $wasVerified = (bool) $item->is_verified;

                $isVerified = (bool) (
                    $result['is_verified'] ?? false
                );

                $isManualPr = (bool) (
                    $result['is_manual_pr'] ?? false
                );

                // ==================================
                // DETERMINE AVAILABILITY STATUS
                // ==================================

                if ($isManualPr) {
                    $availabilityStatus =
                        'manual_procurement';

                    $summary['manual_procurement']++;

                } elseif ($isVerified) {
                    $availabilityStatus = 'pending';

                    $summary['verified']++;

                    if (!$wasVerified) {
                        $summary['newly_verified']++;
                    }

                } else {
                    $availabilityStatus =
                        'requires_review';

                    $summary['requires_review']++;
                }

                // ==================================
                // PRESERVE ORIGINAL BOM SNAPSHOT
                // ==================================

                // Do not overwrite material code,
                // description, unit or requested
                // quantity from the original request.

                $item->update([
                    'material_id' =>
                        $result['material_id'] ?? null,

                    'is_verified' =>
                        $isVerified,

                    'is_manual_pr' =>
                        $isManualPr,

                    'validation_status' =>
                        $result['validation_status']
                        ?? 'not_checked',

                    'availability_status' =>
                        $availabilityStatus,

                    'available_quantity' => null,

                    'warehouse_remarks' =>
                        !empty($result['warnings'])
                            ? implode(
                                ' ',
                                $result['warnings']
                            )
                            : 'Material verified. '
                                .'Warehouse availability '
                                .'must be rechecked.',
                ]);

                $summary['revalidated']++;
            }

            // ==================================
            // RESET OFFICIAL AVAILABILITY REVIEW
            // ==================================

            $requisition->update([
                'status' => 'under_review',

                'reviewed_at' => null,
            ]);

            return [
                'requisition' =>
                    $requisition->refresh(),

                'summary' => $summary,
            ];

        }, 3);
    }

    // ==========================================
    // REVALIDATION ELIGIBILITY
    // ==========================================

    private function ensureRevalidatable(
        Project $project,
        MaterialRequisition $requisition
    ): void {
        if ($project->isCompleted()) {
            $this->fail(
                'Completed projects cannot be revalidated.'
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
                'available',
                'partially_available',
                'unavailable',
            ],
            true
        )) {
            $this->fail(
                'Start warehouse review before '
                .'revalidating materials. '
                .'Allocated and cancelled requisitions '
                .'cannot be revalidated.'
            );
        }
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