<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('service_reports', function (Blueprint $table) {
            $table->id();
            $table->string('reference_number', 50)->unique();

            // One project can have multiple reports over time.
            // Deployment is optional for non-deployment service work.
            $table->foreignId('project_id')
                ->constrained('projects')
                ->restrictOnDelete();

            $table->foreignId('deployment_id')
                ->nullable()
                ->constrained('deployments')
                ->restrictOnDelete();

            $table->foreignId('created_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->foreignId('foreman_id')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->enum('report_type', ['daily', 'commissioning'])
                ->default('daily');
            $table->date('report_date');

            // Daily reports always use sequence 1 in the application.
            // Commissioning reports receive a separate sequence for
            // the same project, report date and report type.
            $table->unsignedInteger('sequence')->default(1);

            // A database-level safeguard against duplicate daily reports.
            // Commissioning rows produce NULL, allowing multiple reports.
            // This generated column is not directly writable by the app.
            $table->date('daily_report_date')
                ->nullable()
                ->storedAs("CASE WHEN report_type = 'daily' THEN report_date ELSE NULL END");

            $table->unique(
                ['project_id', 'daily_report_date'],
                'sr_one_daily_per_project_date'
            );

            $table->unique(
                ['project_id', 'report_date', 'report_type', 'sequence'],
                'sr_project_date_type_sequence'
            );

            // Preserve project and crew information as it was recorded,
            // rather than rewriting historical reports when masters change.
            // The live project and deployment links remain intact.
            $table->json('project_snapshot')->nullable();
            $table->json('crew_snapshot')->nullable();

            // Details and site conditions.
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->string('location', 500)->nullable();
            $table->json('site_checks')->nullable();
            $table->json('weather')->nullable();
            $table->json('system_information')->nullable();

            // Daily service technical checks are conditional and optional.
            // Commissioning checks are mandatory at submission.
            // Every unmeasured reading remains null, never defaulted to zero.
            $table->json('readings')->nullable();
            $table->json('tests')->nullable();
            $table->json('thermal_scan')->nullable();

            // Outcome and recommended follow-up.
            $table->string('overall_outcome', 100)->nullable();
            $table->longText('findings')->nullable();
            $table->longText('recommendations')->nullable();
            $table->longText('follow_up_actions')->nullable();
            $table->date('follow_up_date')->nullable();

            // Sign-off information and references to authorized
            // signature attachments are stored separately from images.
            $table->json('sign_off')->nullable();

            // Shared review workflow for both report types.
            $table->enum('status', [
                'draft',
                'submitted',
                'returned',
                'approved',
            ])->default('draft');

            $table->unsignedInteger('revision')->default(1);
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('returned_at')->nullable();

            $table->foreignId('reviewed_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->text('review_note')->nullable();

            $table->timestamps();

            $table->index(['status', 'report_date'], 'sr_status_date');
            $table->index(['foreman_id', 'report_date'], 'sr_foreman_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_reports');
    }
};
