<?php

use App\Enums\UserRole;
use App\Http\Controllers\Admin\ActivityLogController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\UserController;
// System Admin
use App\Http\Controllers\Designer\BomController;
use App\Http\Controllers\Designer\DashboardController as DesignerDashboardController;
use App\Http\Controllers\Designer\DocumentController as DesignerDocumentController;
// Field Operations - Project Planner
use App\Http\Controllers\Designer\PlansDrawingsController;
use App\Http\Controllers\Designer\ProjectController as DesignerProjectController;
use App\Http\Controllers\Planner\DashboardController as PlannerDashboardController;
use App\Http\Controllers\Planner\DeploymentController;
use App\Http\Controllers\Planner\MaterialRequisitionController;
// Survey & Design - Designer
use App\Http\Controllers\Planner\ProjectController;
use App\Http\Controllers\Planner\WorkerController;
use App\Http\Controllers\ServiceReportController;
use App\Http\Controllers\ServiceReportAttachmentController;
use App\Http\Controllers\ServiceReportOutputController;
use App\Http\Controllers\ToolboxTalkAttachmentController;
use App\Http\Controllers\ToolboxTalkController;
use App\Http\Controllers\ToolboxTalkPdfController;
use App\Http\Controllers\Warehouseman\DashboardController as WarehousemanDashboardController;
// Warehouse Man
use App\Http\Controllers\Warehouseman\InventoryController as WarehousemanInventoryController;
use App\Http\Controllers\Warehouseman\MaterialAllocationController as WarehousemanAllocationController;
use App\Http\Controllers\Warehouseman\MaterialController as WarehousemanMaterialController;
use App\Http\Controllers\Warehouseman\MaterialRequisitionController as WarehousemanRequisitionController;
use App\Http\Controllers\Warehouseman\StockMovementController as WarehousemanStockMovementController;
use Illuminate\Support\Facades\Route;

// ==========================================
// HOME
// ==========================================

Route::get('/', function () {
    return auth()->check()
        ? redirect()->route('dashboard')
        : redirect()->route('login');
})->name('home');

// ==========================================
// AUTHENTICATED ROUTES
// ==========================================

Route::middleware(['auth', 'verified'])->group(function () {

    // Shared Toolbox Talk. Both controllers enforce role and record access.
    Route::prefix('toolbox-talk')->name('toolbox-talk.')->group(function () {
        Route::get('/', [ToolboxTalkController::class, 'index'])->name('index');
        Route::post('/deployments/{deployment}/start', [ToolboxTalkController::class, 'start'])->name('start');
        Route::post('/general', [ToolboxTalkController::class, 'createGeneral'])->name('general');
        Route::get('/{toolboxTalk}', [ToolboxTalkController::class, 'show'])->name('show');
        Route::get('/{toolboxTalk}/pdf', ToolboxTalkPdfController::class)->name('pdf');
        Route::put('/{toolboxTalk}', [ToolboxTalkController::class, 'update'])->name('update');
        Route::post('/{toolboxTalk}/submit', [ToolboxTalkController::class, 'submit'])->name('submit');
        Route::post('/{toolboxTalk}/attachments', [ToolboxTalkAttachmentController::class, 'store'])->name('attachments.store');
        Route::get('/{toolboxTalk}/attachments/{attachment}', [ToolboxTalkAttachmentController::class, 'show'])->name('attachments.show');
        Route::get('/{toolboxTalk}/attachments/{attachment}/download', [ToolboxTalkAttachmentController::class, 'download'])->name('attachments.download');
        Route::patch('/{toolboxTalk}/attachments/{attachment}', [ToolboxTalkAttachmentController::class, 'update'])->name('attachments.update');
        Route::delete('/{toolboxTalk}/attachments/{attachment}', [ToolboxTalkAttachmentController::class, 'destroy'])->name('attachments.destroy');
    });

    // Shared Service Reports: access is checked against the actor's role,
    // report ownership and revision in each controller and service.
    Route::prefix('service-reports')->name('service-reports.')->group(function () {
        Route::get('/', [ServiceReportController::class, 'index'])->name('index');
        Route::post('/', [ServiceReportController::class, 'store'])->name('store');

        Route::get('/projects/{project}/gantt', [ServiceReportController::class, 'gantt'])
            ->whereNumber('project')->name('projects.gantt');
        Route::put('/projects/{project}/plan', [ServiceReportController::class, 'savePlan'])
            ->whereNumber('project')->name('projects.plan');

        Route::get('/{serviceReport}', [ServiceReportController::class, 'show'])
            ->whereNumber('serviceReport')->name('show');
        Route::put('/{serviceReport}', [ServiceReportController::class, 'update'])
            ->whereNumber('serviceReport')->name('update');
        Route::put('/{serviceReport}/progress', [ServiceReportController::class, 'saveProgress'])
            ->whereNumber('serviceReport')->name('progress');
        Route::post('/{serviceReport}/submit', [ServiceReportController::class, 'submit'])
            ->whereNumber('serviceReport')->name('submit');
        Route::post('/{serviceReport}/return', [ServiceReportController::class, 'returnForRevision'])
            ->whereNumber('serviceReport')->name('return');
        Route::post('/{serviceReport}/approve', [ServiceReportController::class, 'approve'])
            ->whereNumber('serviceReport')->name('approve');

        Route::get('/{serviceReport}/pdf', [ServiceReportOutputController::class, 'pdf'])
            ->whereNumber('serviceReport')->name('pdf');
        Route::post('/{serviceReport}/signed-pdf', [ServiceReportOutputController::class, 'signedPdf'])
            ->whereNumber('serviceReport')->name('signed-pdf');
        Route::post('/{serviceReport}/attachments/{attachment}/compress', [ServiceReportOutputController::class, 'compress'])
            ->whereNumber(['serviceReport', 'attachment'])->name('attachments.compress');

        Route::post('/{serviceReport}/attachments', [ServiceReportAttachmentController::class, 'store'])
            ->whereNumber('serviceReport')->name('attachments.store');
        Route::get('/{serviceReport}/attachments/{attachment}', [ServiceReportAttachmentController::class, 'show'])
            ->whereNumber(['serviceReport', 'attachment'])->name('attachments.show');
        Route::get('/{serviceReport}/attachments/{attachment}/download', [ServiceReportAttachmentController::class, 'download'])
            ->whereNumber(['serviceReport', 'attachment'])->name('attachments.download');
        Route::patch('/{serviceReport}/attachments/{attachment}', [ServiceReportAttachmentController::class, 'update'])
            ->whereNumber(['serviceReport', 'attachment'])->name('attachments.update');
        Route::delete('/{serviceReport}/attachments/{attachment}', [ServiceReportAttachmentController::class, 'destroy'])
            ->whereNumber(['serviceReport', 'attachment'])->name('attachments.destroy');
    });

    Route::get('/warehouse-inventory', fn () => redirect()->route('planner.warehouse-inventory'))
        ->middleware('role:project_planner')->name('warehouse-inventory');

    // ROLE-BASED DASHBOARD REDIRECTION

    Route::get('/dashboard', function () {
        return redirect()->route(
            match (auth()->user()->role) {
                UserRole::SystemAdmin => 'admin.dashboard',
                UserRole::Designer => 'designer.dashboard',
                UserRole::ProjectPlanner => 'planner.dashboard',
                UserRole::Foreman => 'foreman.dashboard',
                UserRole::Worker => 'worker.dashboard',
                UserRole::Warehouseman => 'warehouseman.dashboard',
                default => abort(403),
            }
        );
    })->name('dashboard');

    // ==========================================
    // SYSTEM ADMIN
    // ==========================================

    Route::prefix('admin')
        ->name('admin.')
        ->middleware('role:system_admin')
        ->group(function () {

            // Dashboard
            Route::get('/dashboard', [
                DashboardController::class,
                'index',
            ])->name('dashboard');

            // User Management - READ
            Route::get('/users', [
                UserController::class,
                'index',
            ])->name('users');

            // User Management - CREATE
            Route::post('/users', [
                UserController::class,
                'store',
            ])->name('users.store');

            // User Management - UPDATE
            Route::put('/users/{user}', [
                UserController::class,
                'update',
            ])->name('users.update');

            // User Management - DELETE
            Route::delete('/users/{user}', [
                UserController::class,
                'destroy',
            ])->name('users.destroy');

            // Activity Logs
            Route::get('/activity-logs', [
                ActivityLogController::class,
                'index',
            ])->name('activity-logs');

        });

    // ==========================================
    // SURVEY & DESIGN - DESIGNER
    // ==========================================

    Route::prefix('designer')
        ->name('designer.')
        ->middleware('role:designer')
        ->group(function () {

            // Dashboard
            Route::get('/dashboard', [
                DesignerDashboardController::class,
                'index',
            ])->name('dashboard');

            // Projects Directory
            Route::get('/projects', [
                DesignerProjectController::class,
                'index',
            ])->name('projects');

            // Individual Project Details
            Route::get('/projects/{project}', [
                DesignerProjectController::class,
                'show',
            ])->name('projects.show');

            // Engineering Document Library
            Route::get('/plans-drawings', [
                PlansDrawingsController::class,
                'index',
            ])->name('plans-drawings');

            // Bill of Materials Workspace
            Route::get('/bill-of-materials', [
                BomController::class,
                'index',
            ])->name('bill-of-materials');

            // ==================================
            // BOM PARSING
            // ==================================

            Route::post('/projects/{project}/bom/preview', [
                DesignerDocumentController::class,
                'previewBom',
            ])->name('projects.bom.preview');

            Route::post('/projects/{project}/bom/validate', [
                DesignerDocumentController::class,
                'validateBom',
            ])->name('projects.bom.validate');

            // ==================================
            // DOCUMENT MANAGEMENT - CREATE
            // ==================================

            Route::post('/projects/{project}/documents', [
                DesignerDocumentController::class,
                'store',
            ])->name('projects.documents.store');

            // ==================================
            // DOCUMENT MANAGEMENT - READ
            // ==================================

            // Preview Saved Document
            Route::get(
                '/projects/{project}/documents/{document}/preview',
                [
                    DesignerDocumentController::class,
                    'preview',
                ]
            )->name('projects.documents.preview');

            // Download Original Document
            Route::get(
                '/projects/{project}/documents/{document}/download',
                [
                    DesignerDocumentController::class,
                    'download',
                ]
            )->name('projects.documents.download');

            // ==================================
            // DOCUMENT MANAGEMENT - UPDATE
            // ==================================

            // Edit Document Details
            Route::put(
                '/projects/{project}/documents/{document}',
                [
                    DesignerDocumentController::class,
                    'update',
                ]
            )->name('projects.documents.update');

            // Edit Saved BOM Materials
            Route::put(
                '/projects/{project}/documents/{document}/materials',
                [
                    DesignerDocumentController::class,
                    'updateBomItems',
                ]
            )->name('projects.documents.materials.update');

            // Replace Existing Document
            Route::post(
                '/projects/{project}/documents/{document}/replace',
                [
                    DesignerDocumentController::class,
                    'replace',
                ]
            )->name('projects.documents.replace');

            // ==================================
            // DOCUMENT MANAGEMENT - ARCHIVE
            // ==================================

            Route::delete(
                '/projects/{project}/documents/{document}',
                [
                    DesignerDocumentController::class,
                    'destroy',
                ]
            )->name('projects.documents.destroy');

        });

    // ==========================================
    // FIELD OPERATIONS - PROJECT PLANNER
    // ==========================================

    Route::prefix('planner')
        ->name('planner.')
        ->middleware('role:project_planner')
        ->group(function () {

            // ==================================
            // DASHBOARD
            // ==================================

            Route::get('/dashboard', [
                PlannerDashboardController::class,
                'index',
            ])->name('dashboard');

            // ==================================
            // PROJECT MANAGEMENT
            // ==================================

            Route::get('/projects', [
                ProjectController::class,
                'index',
            ])->name('projects');

            Route::post('/projects', [
                ProjectController::class,
                'store',
            ])->name('projects.store');

            Route::put('/projects/{project}', [
                ProjectController::class,
                'update',
            ])->name('projects.update');

            Route::post('/projects/{project}/next-stage', [
                ProjectController::class,
                'nextStage',
            ])->name('projects.next-stage');

            Route::delete('/projects/{project}', [
                ProjectController::class,
                'destroy',
            ])->name('projects.destroy');

            Route::post('/projects/{project}/documents', [DesignerDocumentController::class, 'store'])->name('projects.documents.store');
            Route::get('/projects/{project}/documents/{document}/preview', [DesignerDocumentController::class, 'preview'])->name('projects.documents.preview');
            Route::put('/projects/{project}/documents/{document}', [DesignerDocumentController::class, 'update'])->name('projects.documents.update');
            Route::put('/projects/{project}/documents/{document}/materials', [DesignerDocumentController::class, 'updateBomItems'])->name('projects.documents.materials.update');
            Route::post('/projects/{project}/documents/{document}/replace', [DesignerDocumentController::class, 'replace'])->name('projects.documents.replace');
            Route::delete('/projects/{project}/documents/{document}', [DesignerDocumentController::class, 'destroy'])->name('projects.documents.destroy');
            Route::post('/projects/{project}/bom/preview', [DesignerDocumentController::class, 'previewBom'])->name('projects.bom.preview');
            Route::post('/projects/{project}/bom/validate', [DesignerDocumentController::class, 'validateBom'])->name('projects.bom.validate');

            // DESIGN DOCUMENT REVIEW AND HANDOVER
            Route::get('/projects/{project}/documents/{document}/download', [ProjectController::class, 'downloadDocument'])->name('projects.documents.download');
            Route::post('/projects/{project}/documents/{document}/review', [ProjectController::class, 'reviewDocument'])->name('projects.documents.review');
            Route::post('/projects/{project}/design-handover/accept', [ProjectController::class, 'acceptDesignHandover'])->name('projects.design-handover.accept');

            // ==================================
            // MATERIAL REQUISITIONS
            // ==================================

            // WORKER MANAGEMENT
            Route::get('/workers', [WorkerController::class, 'index'])->name('workers');
            Route::post('/workers', [WorkerController::class, 'store'])->name('workers.store');
            Route::get('/workers/{worker}', [WorkerController::class, 'show'])->name('workers.show');
            Route::put('/workers/{worker}', [WorkerController::class, 'update'])->name('workers.update');
            Route::post('/workers/{worker}/deactivate', [WorkerController::class, 'deactivate'])->name('workers.deactivate');
            Route::post('/workers/{worker}/reactivate', [WorkerController::class, 'reactivate'])->name('workers.reactivate');

            // CENTRAL DEPLOYMENT WORKSPACE (frontend preview)
            Route::inertia('/deployment', 'planner/deployment')->name('deployment');
            Route::get('/toolbox-talk', [ToolboxTalkController::class, 'index'])->name('toolbox-talk');
            Route::get('/material-requisitions', [MaterialRequisitionController::class, 'directory'])->name('material-requisitions');
            Route::get('/service-reports', [ServiceReportController::class, 'index'])->name('service-reports');
            Route::inertia('/site-acceptance', 'planner/site-acceptance')->name('site-acceptance');
            Route::inertia('/warehouse-inventory', 'planner/warehouse-inventory')->name('warehouse-inventory');

            // DEPLOYMENT PREPARATION
            Route::prefix('projects/{project}/deployments')
                ->name('projects.deployments.')
                ->group(function () {
                    Route::get('/', [DeploymentController::class, 'index'])->name('index');
                    Route::post('/', [DeploymentController::class, 'store'])->name('store');
                    Route::put('/{deployment}', [DeploymentController::class, 'update'])->name('update');
                    Route::post('/{deployment}/confirm', [DeploymentController::class, 'confirm'])->name('confirm');
                });

            Route::prefix('projects/{project}/requisitions')
                ->name('projects.requisitions.')
                ->group(function () {

                    // Requisition History

                    Route::get('/', [
                        MaterialRequisitionController::class,
                        'index',
                    ])->name('index');

                    // Create Requisition Page

                    Route::get('/create', [
                        MaterialRequisitionController::class,
                        'create',
                    ])->name('create');

                    // Save New Draft

                    Route::post('/', [
                        MaterialRequisitionController::class,
                        'store',
                    ])->name('store');

                    // View Requisition

                    Route::get('/{requisition}', [
                        MaterialRequisitionController::class,
                        'show',
                    ])->name('show');

                    // Update Draft

                    Route::put('/{requisition}', [
                        MaterialRequisitionController::class,
                        'update',
                    ])->name('update');

                    // Submit to Warehouse

                    Route::post('/{requisition}/submit', [
                        MaterialRequisitionController::class,
                        'submit',
                    ])->name('submit');

                    // Cancel Requisition

                    Route::post('/{requisition}/cancel', [
                        MaterialRequisitionController::class,
                        'cancel',
                    ])->name('cancel');

                    // Delete Unsubmitted Draft

                    Route::delete('/{requisition}', [
                        MaterialRequisitionController::class,
                        'destroy',
                    ])->name('destroy');

                });

        });

    // ==========================================
    // FOREMAN / LEADMAN
    // ==========================================

    Route::prefix('foreman')
        ->name('foreman.')
        ->middleware('role:foreman')
        ->group(function () {

            Route::inertia('/dashboard', 'foreman/dashboard')
                ->name('dashboard');

            Route::inertia('/projects', 'foreman/projects')
                ->name('projects');

            Route::inertia('/attendance', 'foreman/attendance')
                ->name('attendance');

            Route::get('/toolbox-talk', [ToolboxTalkController::class, 'index'])
                ->name('toolbox-talk');

            Route::get('/service-reports', [ServiceReportController::class, 'index'])
                ->name('service-reports');

            Route::inertia('/weather-logs', 'foreman/weather-logs')
                ->name('weather-logs');

            Route::inertia('/site-acceptance', 'foreman/site-acceptance')
                ->name('site-acceptance');

        });

    // ==========================================
    // WORKER
    // ==========================================

    Route::prefix('worker')
        ->name('worker.')
        ->middleware('role:worker')
        ->group(function () {

            Route::inertia('/dashboard', 'worker/dashboard')
                ->name('dashboard');

        });

    // ==========================================
    // WAREHOUSEMAN
    // ==========================================

    // ==========================================
    // WAREHOUSE INVENTORY - WAREHOUSEMAN
    // ==========================================

    Route::prefix('warehouseman')
        ->name('warehouseman.')
        ->middleware('role:warehouseman')
        ->group(function () {

            // Dashboard
            Route::get('/dashboard', [
                WarehousemanDashboardController::class,
                'index',
            ])->name('dashboard');

            // Material Master
            Route::get('/materials', [
                WarehousemanMaterialController::class,
                'index',
            ])->name('materials');

            Route::post('/materials', [
                WarehousemanMaterialController::class,
                'store',
            ])->name('materials.store');

            Route::get('/materials/{material}', [
                WarehousemanMaterialController::class,
                'show',
            ])->name('materials.show');

            Route::put('/materials/{material}', [
                WarehousemanMaterialController::class,
                'update',
            ])->name('materials.update');

            Route::delete('/materials/{material}', [
                WarehousemanMaterialController::class,
                'destroy',
            ])->name('materials.destroy');

            Route::post('/materials/{material}/deactivate', [
                WarehousemanMaterialController::class,
                'deactivate',
            ])->name('materials.deactivate');

            Route::post('/materials/{material}/reactivate', [
                WarehousemanMaterialController::class,
                'reactivate',
            ])->name('materials.reactivate');

            Route::post('/materials/{material}/verify', [
                WarehousemanMaterialController::class,
                'verify',
            ])->name('materials.verify');

            // Inventory Management
            Route::get('/inventory', [
                WarehousemanInventoryController::class,
                'index',
            ])->name('inventory');

            Route::get('/inventory/materials/search', [
                WarehousemanInventoryController::class,
                'searchMaterials',
            ])->name('inventory.materials.search');

            Route::post('/inventory', [
                WarehousemanInventoryController::class,
                'store',
            ])->name('inventory.store');

            Route::get('/inventory/{inventory}', [
                WarehousemanInventoryController::class,
                'show',
            ])->name('inventory.show');

            Route::put('/inventory/{inventory}', [
                WarehousemanInventoryController::class,
                'update',
            ])->name('inventory.update');

            Route::post('/inventory/{inventory}/stock-in', [
                WarehousemanInventoryController::class,
                'stockIn',
            ])->name('inventory.stock-in');

            Route::post('/inventory/{inventory}/stock-out', [
                WarehousemanInventoryController::class,
                'stockOut',
            ])->name('inventory.stock-out');

            Route::post('/inventory/{inventory}/adjust', [
                WarehousemanInventoryController::class,
                'adjust',
            ])->name('inventory.adjust');

            // Material Requisitions
            Route::get('/requisitions', [
                WarehousemanRequisitionController::class,
                'index',
            ])->name('requisitions');

            Route::get('/requisitions/{requisition}', [
                WarehousemanRequisitionController::class,
                'show',
            ])->name('requisitions.show');

            Route::post('/requisitions/{requisition}/start-review', [
                WarehousemanRequisitionController::class,
                'startReview',
            ])->name('requisitions.start-review');

            // Confirm Material Availability
            Route::post('/requisitions/{requisition}/confirm-availability', [
                WarehousemanRequisitionController::class,
                'confirmAvailability',
            ])->name('requisitions.confirm-availability');

            Route::post('/requisitions/{requisition}/revalidate', [
                WarehousemanRequisitionController::class,
                'revalidate',
            ])->name('requisitions.revalidate');

            // Allocate Materials
            Route::post('/requisitions/{requisition}/allocate', [
                WarehousemanRequisitionController::class,
                'allocate',
            ])->name('requisitions.allocate');

            // Stock Movements - frontend preview
            Route::get('/stock-movements', [
                WarehousemanStockMovementController::class,
                'index',
            ])
                ->name('stock-movements');

            // Material Allocations
            // Frontend-only preview (no database transactions)
            Route::inertia('/allocations/preview', 'warehouseman/allocations')
                ->name('allocations.preview');

            Route::get('/allocations', [
                WarehousemanAllocationController::class,
                'index',
            ])->name('allocations');

            Route::get('/allocations/{allocation}', [
                WarehousemanAllocationController::class,
                'show',
            ])->name('allocations.show');

            Route::post('/allocations/{allocation}/release', [
                WarehousemanAllocationController::class,
                'release',
            ])->name('allocations.release');

            Route::post('/allocations/{allocation}/cancel', [
                WarehousemanAllocationController::class,
                'cancel',
            ])->name('allocations.cancel');

        });

});

// ==========================================
// ACCOUNT SETTINGS
// ==========================================

require __DIR__.'/settings.php';
