<?php

namespace App\Services;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use App\Models\MaterialAllocation;
use App\Models\MaterialRequisitionItem;
use App\Models\Project;

class ProjectLifecycleService
{
    private const HOLD_REASON = '[WAREHOUSE_MATERIALS] Material requirements remain unresolved or unavailable.';

    // Called inside the warehouse transaction with the project row locked.
    public function synchronize(Project $project, int $actorId, bool $advance = false): void
    {
        if ($project->isCompleted() || $project->current_stage !== ProjectStage::MaterialRequisition) {
            return;
        }

        $requisitions = $project->submittedRequisitions()->get();
        $blocked = $requisitions->contains(fn ($r) => in_array($r->status, [
            'under_review', 'unavailable', 'partially_available',
        ], true));
        $ready = $requisitions->isNotEmpty() && $requisitions->every(
            fn ($r) => in_array($r->status, ['available', 'allocated'], true)
        );

        if ($blocked && ! $project->isOnHold()) {
            $before = $project->status;
            $project->forceFill([
                'status' => ProjectStatus::OnHold,
                'status_before_hold' => $before,
                'held_at' => now(),
                'hold_reason' => self::HOLD_REASON,
            ])->save();
            $this->log($project, $actorId, ProjectStage::MaterialRequisition, $before, 'held', self::HOLD_REASON);
        } elseif ($ready && $project->isOnHold() && $project->hold_reason === self::HOLD_REASON && $project->status_before_hold !== null && $project->status_before_hold !== ProjectStatus::OnHold) {
            $project->forceFill([
                'status' => $project->status_before_hold,
                'status_before_hold' => null,
                'held_at' => null,
                'hold_reason' => null,
            ])->save();
            $this->log($project, $actorId, ProjectStage::MaterialRequisition, ProjectStatus::OnHold, 'resumed', 'Warehouse material availability resolved.');
        }

        if (! $advance || ! $ready || $project->isOnHold() || ! $requisitions->every(fn ($r) => $r->status === 'allocated')) {
            return;
        }

        // Every active BOM line must be covered by actual releases, not merely reservations.
        $bom = $project->bomItems()->active()->get();
        if ($bom->isEmpty() || ! $project->hasReadyBom()) {
            return;
        }
        $items = MaterialRequisitionItem::query()
            ->whereIn('material_requisition_id', $requisitions->pluck('id'))
            ->get();
        $allocations = MaterialAllocation::query()
            ->whereIn('material_requisition_item_id', $items->pluck('id'))
            ->get()->groupBy('material_requisition_item_id');
        $releasedByBom = [];
        foreach ($items as $item) {
            $released = '0';
            foreach ($allocations->get($item->id, []) as $allocation) {
                $released = bcadd($released, (string) $allocation->released_quantity, 4);
            }
            if (bccomp($released, (string) $item->requested_quantity, 4) !== 0) {
                return;
            }
            $key = $item->project_bom_item_id;
            $releasedByBom[$key] = bcadd($releasedByBom[$key] ?? '0', $released, 4);
        }
        foreach ($bom as $line) {
            if (bccomp($releasedByBom[$line->id] ?? '0', (string) $line->quantity, 4) < 0) {
                return;
            }
        }
        $before = $project->status;
        $project->forceFill(['current_stage' => ProjectStage::DeploymentPreparation])->save();
        $this->log($project, $actorId, ProjectStage::MaterialRequisition, $before, 'advanced', 'All active BOM requirements released. Deployment preparation unlocked.');
    }

    private function log(Project $project, int $actorId, ProjectStage $fromStage, ProjectStatus $fromStatus, string $action, string $remarks): void
    {
        $project->stageLogs()->create([
            'performed_by' => $actorId,
            'from_stage' => $fromStage->value,
            'to_stage' => $project->current_stage->value,
            'from_status' => $fromStatus->value,
            'to_status' => $project->status->value,
            'action' => $action,
            'remarks' => $remarks,
        ]);
    }
}
