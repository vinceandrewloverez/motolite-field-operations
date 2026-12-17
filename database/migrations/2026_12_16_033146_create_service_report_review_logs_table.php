<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('service_report_review_logs', function (Blueprint $table) {
            $table->id();

            $table->foreignId('service_report_id')
                ->constrained('service_reports')
                ->restrictOnDelete();

            $table->foreignId('performed_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->unsignedInteger('revision')->default(1);

            $table->enum('action', [
                'created',
                'submitted',
                'returned',
                'resubmitted',
                'approved',
            ]);

            $table->enum('from_status', [
                'draft',
                'submitted',
                'returned',
                'approved',
            ])->nullable();

            $table->enum('to_status', [
                'draft',
                'submitted',
                'returned',
                'approved',
            ]);

            $table->longText('remarks')->nullable();

            // Submission/resubmission snapshots will preserve the
            // report fields, crew, activities, progress and referenced
            // evidence IDs for the revision being reviewed.
            // No signature image bytes are stored in this JSON field.
            $table->json('snapshot')->nullable();

            $table->timestamp('occurred_at')->useCurrent();

            $table->timestamps();

            $table->index(
                ['service_report_id', 'revision', 'occurred_at'],
                'sr_review_revision_history'
            );

            $table->index(
                ['performed_by', 'occurred_at'],
                'sr_review_actor_history'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_report_review_logs');
    }
};
