<?php

namespace Database\Seeders;

use App\Enums\ProjectStage;
use App\Enums\ProjectStatus;
use App\Models\Project;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class ProjectSeeder extends Seeder
{
    public function run(): void
    {
        if (!app()->environment('local', 'testing')) {
            throw new \RuntimeException(
                'This seeder is for development only.'
            );
        }

        $planner = User::where(
            'role',
            'project_planner'
        )->firstOrFail();

        $projects = [
            [
                'client' => 'KFC',
                'city' => 'Marilao',
                'province' => 'Bulacan',
                'status' => ProjectStatus::Planned,
                'stage' => ProjectStage::DesignDocumentation,
                'progress' => 0,
                'start' => 7,
                'end' => 18,
            ],
            [
                'client' => 'KFC',
                'city' => 'Meycauayan',
                'province' => 'Bulacan',
                'status' => ProjectStatus::Planned,
                'stage' => ProjectStage::MaterialRequisition,
                'progress' => 0,
                'start' => 10,
                'end' => 22,
            ],
            [
                'client' => 'Robinsons',
                'city' => 'Malolos',]
                'status' => ProjectStatus::Mobilizing,
                'stage' => ProjectStage::Deployment,
                'progress' => 0,
                'start' => 1,
                'end' => 12,
            ],
            [
                'client' => 'SM',
                'city' => 'San Jose del Monte',
                'province' => 'Bulacan',
                'status' => ProjectStatus::Ongoing,
                'stage' => ProjectStage::DailyOperations,
                'progress' => 35,
                'start' => -5,
                'end' => 10,
            ],
            [
                'client' => 'Puregold',
                'city' => 'Quezon City',
                'province' => 'Metro Manila',
                'status' => ProjectStatus::Ongoing,
                'stage' => ProjectStage::DailyOperations,
                'progress' => 65,
                'start' => -10,
                'end' => 5,
            ],
            [
                'client' => 'Mercury Drug',
                'city' => 'Valenzuela',
                'province' => 'Metro Manila',
                'status' => ProjectStatus::Ongoing,
                'stage' => ProjectStage::SiteAcceptance,
                'progress' => 90,
                'start' => -12,
                'end' => 3,
            ],
            [
                'client' => 'KFC',
                'city' => 'Santa Maria',
                'province' => 'Bulacan',
                'status' => ProjectStatus::OnHold,
                'stage' => ProjectStage::MaterialRequisition,
                'progress' => 0,
                'start' => -2,
                'end' => 8,
            ],
            [
                'client' => 'KFC',
                'city' => 'Caloocan',
                'province' => 'Metro Manila',
                'status' => ProjectStatus::OnHold,
                'stage' => ProjectStage::DailyOperations,
                'progress' => 45,
                'start' => -8,
                'end' => 6,
            ],
            [
                'client' => 'Warehouse Facility',
                'city' => 'Bocaue',
                'province' => 'Bulacan',
                'status' => ProjectStatus::Delayed,
                'stage' => ProjectStage::DailyOperations,
                'progress' => 70,
                'start' => -18,
                'end' => -2,
            ],
            [
                'client' => 'Commercial Building',
                'city' => 'Makati',
                'province' => 'Metro Manila',
                'status' => ProjectStatus::Completed,
                'stage' => ProjectStage::Completed,
                'progress' => 100,
                'start' => -20,
                'end' => -5,
            ],
            [
                'client' => 'Residential Rooftop',
                'city' => 'Antipolo',
                'province' => 'Rizal',
                'status' => ProjectStatus::Completed,
                'stage' => ProjectStage::Completed,
                'progress' => 100,
                'start' => -14,
                'end' => -1,
            ],
            [
                'client' => 'Industrial Facility',
                'city' => 'Calamba',
                'province' => 'Laguna',
                'status' => ProjectStatus::Planned,
                'stage' => ProjectStage::DesignDocumentation,
                'progress' => 0,
                'start' => 15,
                'end' => 24,
            ],
        ];

        $seeded = 0;
        $skipped = 0;

        DB::transaction(function () use (
            $projects,
            $planner,
            &$seeded,
            &$skipped
        ) {
            foreach ($projects as $index => $data) {

                $code = sprintf(
                    'TEST-PRJ-%06d',
                    $index + 1
                );

                $project = Project::where(
                    'project_code',
                    $code
                )->lockForUpdate()->first();

                // Protect sample projects already used
                // in actual workflow testing.

                if ($project && (
                    $project->deployments()->exists()
                    || $project->materialRequisitions()->exists()
                    || $project->documents()->exists()
                    || $project->stageLogs()->exists()
                )) {
                    $skipped++;
                    continue;
                }

                $project ??= new Project();

                // ==================================
                // PROJECT IDENTIFICATION
                // ==================================

                $project->project_code = $code;

                $project->project_name =
                    '[TEST] '
                    .$data['client']
                    .' - '
                    .$data['city']
                    .', '
                    .$data['province']
                    .' - Installation';

                $project->client_name =
                    $data['client'];

                $project->client_branch =
                    $data['city'];

                // ==================================
                // CLASSIFICATION
                // ==================================

                $project->classification = 'External';

                $project->job_type = 'Installation';

                $project->site_type = match ($data['client']) {
                    'Residential Rooftop' =>
                        'Rooftop (Residential)',

                    default =>
                        'Rooftop (Commercial)',
                };

                $project->client_segment = match ($data['client']) {
                    'Residential Rooftop' => 'Residential',
                    'Industrial Facility' => 'Industrial',
                    default => 'Commercial',
                };

                // ==================================
                // LOCATION
                // ==================================

                $project->city = $data['city'];

                $project->province = $data['province'];

                $project->site_address =
                    $data['city']
                    .', '
                    .$data['province'];

                $project->cluster = match ($data['province']) {
                    'Bulacan' => 'North Luzon',
                    'Metro Manila' => 'NCR',
                    default => 'South Luzon',
                };

                // ==================================
                // SYSTEM SPECIFICATIONS
                // ==================================

                $project->system_type = 'grid_tied';

                $project->pv_modules =
                    '550 W Solar PV Modules';

                $project->inverters =
                    'Grid-Tied Inverter';

                $project->capacity = match ($data['client']) {
                    'Residential Rooftop' => '5.5 kWp',
                    'Industrial Facility' => '100 kWp',
                    'Warehouse Facility' => '50 kWp',
                    'SM' => '100 kWp',
                    'Robinsons' => '75 kWp',
                    default => '30 kWp',
                };

                // ==================================
                // PROJECT LIFECYCLE
                // ==================================

                $project->status = $data['status'];

                $project->current_stage = $data['stage'];

                $project->progress = $data['progress'];

                // ==================================
                // DYNAMIC SCHEDULE
                // ==================================

                $project->start_date =
                    today()->addDays($data['start']);

                $project->target_date =
                    today()->addDays($data['end']);

                // Reset previous sample status details.

                $project->hold_reason = null;
                $project->held_at = null;
                $project->status_before_hold = null;
                $project->completed_at = null;

                // ==================================
                // ON HOLD PROJECTS
                // ==================================

                if ($data['status'] === ProjectStatus::OnHold) {

                    $project->hold_reason =
                        $data['progress'] === 0
                            ? 'Awaiting material availability.'
                            : 'Site access temporarily unavailable.';

                    $project->held_at = now()->subDay();

                    $project->status_before_hold =
                        $data['progress'] === 0
                            ? ProjectStatus::Planned
                            : ProjectStatus::Ongoing;
                }

                // ==================================
                // COMPLETED PROJECTS
                // ==================================

                if (
                    $data['status'] ===
                    ProjectStatus::Completed
                ) {
                    $project->completed_at =
                        $project->target_date;
                }

                $project->created_by = $planner->id;

                $project->save();

                $seeded++;
            }
        });

        $this->command->info(
            "{$seeded} sample projects created or updated."
        );

        $this->command->info(
            "{$skipped} linked sample projects preserved."
        );
    }
}