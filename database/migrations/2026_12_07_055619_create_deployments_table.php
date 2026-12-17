<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('deployments', function (Blueprint $table) {
            $table->id();

            $table->string('deployment_code', 50)->unique();

            $table->foreignId('project_id')
                ->constrained('projects')
                ->restrictOnDelete();

            $table->foreignId('foreman_id')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->foreignId('prepared_by')
                ->constrained('users')
                ->restrictOnDelete();

            // Deployment schedule
            $table->date('deployment_date')->nullable();
            $table->date('target_completion_date')->nullable();
            $table->time('call_time')->nullable();
            $table->string('assembly_point', 255)->nullable();

            // Preparation requirements
            $table->boolean('tools_ready')->default(false);
            $table->boolean('transport_ready')->default(false);
            $table->boolean('site_access_confirmed')->default(false);

            $table->text('instructions')->nullable();

            // Deployment lifecycle
            $table->enum('status', [
                'draft',
                'ready',
                'deployed',
                'completed',
                'cancelled',
            ])->default('draft')->index();

            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('deployed_at')->nullable();
            $table->timestamp('completed_at')->nullable();

            $table->timestamps();

            $table->index(['project_id', 'status']);
            $table->index(['foreman_id', 'deployment_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('deployments');
    }
};
