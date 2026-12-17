
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('toolbox_talks', function (Blueprint $table) {
            $table->id();

            // DOCUMENT IDENTIFICATION
            $table->string('reference_number', 50)
                ->unique();

            $table->string('category', 30)
                ->default('site');

            // EXISTING PROJECT RELATIONSHIPS
            $table->foreignId('project_id')
                ->nullable()
                ->constrained('projects')
                ->restrictOnDelete();

            $table->foreignId('deployment_id')
                ->nullable()
                ->constrained('deployments')
                ->restrictOnDelete();

            // RESPONSIBLE PERSONNEL
            $table->foreignId('created_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->foreignId('foreman_id')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->foreignId('conducted_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->foreignId('reviewed_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            // STEP 1: SITE DETAILS
            $table->date('briefing_date');
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();

            $table->string('location', 500)->nullable();
            $table->string('work_phase', 100)->nullable();
            $table->string('site_type', 100)->nullable();

            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();

            // STEP 2: SAFETY BRIEFING
            $table->json('safety_topics')->nullable();
            $table->string('other_topic', 500)->nullable();
            $table->text('key_points')->nullable();
            $table->text('work_scope')->nullable();
            $table->text('lessons_learned')->nullable();

            // STEP 4: HAZARDS AND CONTROLS
            $table->json('hazards')->nullable();
            $table->text('additional_controls')->nullable();

            // STEP 5: PPE AND PERMITS
            $table->json('ppe_assessment')->nullable();
            $table->json('work_permits')->nullable();

            // STEP 6: EMERGENCY INFORMATION
            $table->string('nearest_hospital', 255)
                ->nullable();

            $table->string('hospital_contact', 100)
                ->nullable();

            $table->json('emergency_contacts')->nullable();

            // STEP 7: PHOTOS AND SIGN-OFF
            $table->text('observations')->nullable();
            $table->text('near_misses')->nullable();
            $table->text('follow_up_actions')->nullable();

            $table->timestamp('signed_at')->nullable();

            // STEP 8: REVIEW AND SUBMISSION
            $table->string('status', 30)
                ->default('draft');

            $table->boolean('is_late')
                ->default(false);

            $table->text('late_reason')->nullable();

            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('reviewed_at')->nullable();

            $table->timestamps();

            // PREVENT DUPLICATE DAILY SITE BRIEFINGS
            $table->unique(
                [
                    'deployment_id',
                    'briefing_date',
                    'category',
                ],
                'toolbox_deployment_date_category_unique'
            );

            // QUERY PERFORMANCE
            $table->index(['project_id', 'briefing_date']);
            $table->index(['status', 'briefing_date']);
            $table->index(['foreman_id', 'briefing_date']);
            $table->index(['category', 'briefing_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('toolbox_talks');
    }
};
