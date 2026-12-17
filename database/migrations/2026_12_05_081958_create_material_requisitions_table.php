<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('material_requisitions', function (Blueprint $table) {
            $table->id();

            $table->string('requisition_code', 50)->unique();

            $table->foreignId('project_id')
                ->constrained('projects')
                ->restrictOnDelete();

            $table->foreignId('requested_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->date('required_date')->nullable();

            $table->enum('status', [
                'draft',
                'submitted',
                'under_review',
                'partially_available',
                'unavailable',
                'available',
                'allocated',
                'cancelled',
            ])->default('draft');

            $table->text('remarks')->nullable();

            $table->timestamp('submitted_at')->nullable();

            $table->foreignId('reviewed_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamp('reviewed_at')->nullable();

            $table->text('warehouse_remarks')->nullable();

            $table->timestamp('allocated_at')->nullable();

            $table->timestamps();

            $table->index(['project_id', 'status']);
            $table->index('required_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('material_requisitions');
    }
};
