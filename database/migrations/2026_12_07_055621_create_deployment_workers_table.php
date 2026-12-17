<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('deployment_workers', function (Blueprint $table) {
            $table->id();

            $table->foreignId('deployment_id')
                ->constrained('deployments')
                ->restrictOnDelete();

            $table->foreignId('worker_id')
                ->constrained('workers')
                ->restrictOnDelete();

            $table->foreignId('assigned_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamp('assigned_at')
                ->useCurrent();

            $table->timestamps();

            // Prevent duplicate worker assignments
            $table->unique([
                'deployment_id',
                'worker_id',
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('deployment_workers');
    }
};
