<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('material_requisition_items', function (Blueprint $table) {
            $table->id();

            $table->foreignId('material_requisition_id')
                ->constrained('material_requisitions')
                ->cascadeOnDelete();

            $table->foreignId('project_bom_item_id')
                ->constrained('project_bom_items')
                ->restrictOnDelete();

            $table->foreignId('material_id')
                ->nullable()
                ->constrained('materials')
                ->restrictOnDelete();

            // Material snapshot at the time of request

            $table->string('material_code', 255)->nullable();

            $table->text('description');

            $table->string('unit', 50);

            // Material quantities

            $table->decimal('bom_quantity', 15, 4);

            $table->decimal('requested_quantity', 15, 4);

            $table->decimal('available_quantity', 15, 4)
                ->nullable();

            $table->decimal('allocated_quantity', 15, 4)
                ->default(0);

            // Material verification

            $table->boolean('is_manual_pr')->default(false);

            $table->boolean('is_verified')->default(false);

            $table->string('validation_status', 50)
                ->default('not_checked');

            // Warehouse availability

            $table->enum('availability_status', [
                'pending',
                'available',
                'partially_available',
                'unavailable',
                'manual_procurement',
            ])->default('pending');

            $table->text('remarks')->nullable();

            $table->text('warehouse_remarks')->nullable();

            $table->timestamps();

            $table->unique(
                ['material_requisition_id', 'project_bom_item_id'],
                'mr_bom_item_unique'
            );

            $table->index('availability_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('material_requisition_items');
    }
};
