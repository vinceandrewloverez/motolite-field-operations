<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_stage_logs', function (Blueprint $table) {

            $table->id();

            $table->foreignId('project_id')
                ->constrained('projects')
                ->restrictOnDelete();

            $table->foreignId('performed_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->string('from_stage', 50)
                ->nullable();

            $table->string('to_stage', 50);

            $table->string('from_status', 50)
                ->nullable();

            $table->string('to_status', 50);

            $table->enum('action', [
                'registered',
                'advanced',
                'held',
                'resumed',
                'completed',
            ]);

            $table->text('remarks')->nullable();

            $table->timestamps();

            $table->index([
                'project_id',
                'created_at',
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_stage_logs');
    }
};
