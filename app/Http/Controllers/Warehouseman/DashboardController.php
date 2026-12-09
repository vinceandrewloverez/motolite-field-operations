<?php

namespace App\Http\Controllers\Warehouseman;

use App\Http\Controllers\Controller;
use App\Models\Material;
use App\Models\MaterialRequisition;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $statistics = [
            'total_materials' => Material::count(),

            'active_materials' => Material::active()->count(),

            'inactive_materials' => Material::inactive()->count(),

            'materials_for_review' =>
                Material::requiresReview()->count(),

            'incoming_requisitions' =>
                MaterialRequisition::where(
                    'status',
                    'submitted'
                )->count(),

            'under_review' =>
                MaterialRequisition::where(
                    'status',
                    'under_review'
                )->count(),

            'with_shortages' =>
                MaterialRequisition::withShortages()->count(),

            'ready_for_allocation' =>
                MaterialRequisition::where(
                    'status',
                    'available'
                )->count(),

            'allocated_requisitions' =>
                MaterialRequisition::allocated()->count(),
        ];

        $recentRequisitions = MaterialRequisition::query()
            ->whereNotNull('submitted_at')
            ->with([
                'project:id,project_code,project_name',
                'requester:id,name',
            ])
            ->withCount('items')
            ->latest('submitted_at')
            ->limit(10)
            ->get();

        return Inertia::render('warehouseman/dashboard', [
            'statistics' => $statistics,
            'recent_requisitions' => $recentRequisitions,
        ]);
    }
}