<?php

namespace Database\Seeders;

use App\Models\Deployment;
use App\Models\Project;
use App\Models\ToolboxTalk;
use App\Models\User;
use App\Models\Worker;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class ToolboxTalkDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new \RuntimeException('Demo seeder is restricted to local/testing environments.');
        }

        DB::transaction(function () {
            $project = Project::where('project_code', 'PRJ-000011')->where('client_name', 'Test 2')->firstOrFail();
            $planner = User::whereKey(3)->where('role', 'project_planner')->firstOrFail();
            $foreman = User::whereKey(4)->where('role', 'foreman')->firstOrFail();
            $worker = Worker::whereKey(16)->where('is_active', true)->firstOrFail();
            $today = CarbonImmutable::today('Asia/Manila');
            $dates = collect([-4, -3, -1, 0, 1, 2, 3])->map(fn ($offset) => $today->addDays($offset)->toDateString())->all();
            $code = 'DEMO-TT-'.$today->format('ymd');

            $deployment = Deployment::whereKey(6)->where('project_id', $project->id)->lockForUpdate()->firstOrFail();
            if ($deployment->instructions === 'DEMO ONLY - not an operational authorization.') {
                $this->command?->info('Demo already seeded. No records changed.');

                return;
            }
            if ($deployment->status !== 'draft' || (int) $deployment->foreman_id !== (int) $foreman->id || $deployment->confirmed_at !== null) {
                throw new \RuntimeException('Expected unconfirmed test draft. No records changed.');
            }
            if (ToolboxTalk::where('deployment_id', $deployment->id)->exists() || Deployment::where('project_id', $project->id)->where('id', '!=', $deployment->id)->where('status', '!=', 'cancelled')->exists()) {
                throw new \RuntimeException('Existing operational records found. No records changed.');
            }

            $deployment->forceFill([
                'project_id' => $project->id,
                'foreman_id' => $foreman->id,
                'prepared_by' => $planner->id,
                'deployment_date' => $dates[0],
                'target_completion_date' => $dates[6],
                'working_dates' => $dates,
                'call_time' => '07:00:00',
                'assembly_point' => 'DEMO - Test site',
                'vehicle_type' => 'not_required',
                'tools_ready' => true,
                'transport_ready' => true,
                'site_access_confirmed' => true,
                'instructions' => 'DEMO ONLY - not an operational authorization.',
                'status' => 'ready',
                'confirmed_at' => CarbonImmutable::parse($dates[0].' 07:00:00', 'Asia/Manila'),
            ])->saveQuietly();

            $deployment->workers()->syncWithoutDetaching([$worker->id => ['assigned_by' => $planner->id, 'assigned_at' => now()]]);

            foreach ([$dates[0], $dates[1]] as $i => $date) {
                $stamp = CarbonImmutable::parse($date.' 08:30:00', 'Asia/Manila');
                $talk = new ToolboxTalk;
                $talk->forceFill([
                    'reference_number' => $code.'-S'.($i + 1),
                    'category' => 'site',
                    'project_id' => $project->id,
                    'deployment_id' => $deployment->id,
                    'created_by' => $foreman->id,
                    'foreman_id' => $foreman->id,
                    'conducted_by' => $foreman->id,
                    'briefing_date' => $date,
                    'start_time' => '08:00:00',
                    'end_time' => '08:30:00',
                    'location' => 'DEMO - Test site',
                    'safety_topics' => ['PPE', 'Housekeeping'],
                    'work_scope' => 'DEMO ONLY - simulated work activities.',
                    'key_points' => 'Synthetic UI test record; no actual briefing conducted.',
                    'hazards' => [['hazard' => 'Demo hazard', 'control' => 'Demo control']],
                    'ppe_assessment' => [['item' => 'Safety helmet', 'status' => 'compliant']],
                    'nearest_hospital' => 'DEMO - not a real emergency facility',
                    'status' => 'submitted',
                    'is_late' => false,
                    'signed_at' => $stamp,
                    'submitted_at' => $stamp,
                ])->saveQuietly();
                foreach ($deployment->workers()->get() as $worker) {
                    $talk->attendances()->create([
                        'worker_id' => $worker->id,
                        'participant_type' => 'worker',
                        'participant_name' => $worker->full_name,
                        'position' => $worker->position,
                        'attendance_status' => 'present',
                        'arrival_time' => '07:45:00',
                        'briefing_acknowledged' => true,
                        'acknowledged_at' => $stamp,
                        'recorded_by' => $foreman->id,
                        'remarks' => 'DEMO ONLY - simulated attendance.',
                    ]);
                }
            }

            foreach (['submitted', 'draft'] as $i => $status) {
                $stamp = $status === 'submitted' ? now() : null;
                $talk = new ToolboxTalk;
                $talk->forceFill([
                    'reference_number' => $code.'-G'.($i + 1),
                    'category' => 'general',
                    'created_by' => $foreman->id,
                    'conducted_by' => $foreman->id,
                    'briefing_date' => $today->toDateString(),
                    'location' => 'DEMO - Training room',
                    'safety_topics' => ['Safety orientation'],
                    'key_points' => 'Synthetic UI test record.',
                    'status' => $status,
                    'signed_at' => $stamp,
                    'submitted_at' => $stamp,
                ])->saveQuietly();
            }
            $this->command?->info('Demo deployment and four Toolbox Talks created.');
        });
    }
}
