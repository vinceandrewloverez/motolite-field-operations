<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->id();

            // Project Identification
            $table->string('project_code', 50)->unique();
            $table->string('project_name');
            $table->string('client_name');
            $table->string('client_branch')->nullable();

            // Project Classification
            $table->string('job_type');
            $table->string('classification');
            $table->string('cluster')->nullable();
            $table->string('status')->default('planned');

            // Site Address
            $table->string('street')->nullable();
            $table->string('barangay')->nullable();
            $table->string('city');
            $table->string('province');
            $table->string('region')->nullable();

            // GPS Coordinates
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();

            // System Specifications
            $table->enum('system_type', [
                'grid_tied',
                'hybrid',
                'off_grid',
                'bess',
            ])->nullable();

            $table->text('pv_modules')->nullable();
            $table->text('inverters')->nullable();
            $table->text('batteries')->nullable();
            $table->string('capacity')->nullable();

            // Project Schedule
            $table->date('start_date')->nullable();
            $table->date('target_date')->nullable();
            $table->date('completed_at')->nullable();

            // Project Progress
            $table->unsignedTinyInteger('progress')->default(0);

            // Project Ownership
            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            // Database Indexes
            $table->index('status');
            $table->index('cluster');
            $table->index('target_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('projects');
    }
};
