<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('material_allocations', function (Blueprint $table) {
            $table->id();

            $table->string('allocation_code', 50)->unique();

            // ==================================
            // REFERENCES
            // ==================================

            $table->foreignId('material_requisition_item_id')
                ->constrained('material_requisition_items')
                ->restrictOnDelete();

            $table->foreignId('inventory_id')
                ->constrained('inventories')
                ->restrictOnDelete();

            // ==================================
            // QUANTITIES
            // ==================================

            $table->decimal('allocated_quantity', 15, 4);

            $table->decimal('released_quantity', 15, 4)
                ->default(0);

            $table->decimal('cancelled_quantity', 15, 4)
                ->default(0);

            // ==================================
            // ALLOCATION STATUS
            // ==================================

            $table->enum('status', [
                'reserved',
                'partially_released',
                'released',
                'cancelled',
                'closed',
            ])->default('reserved');

            // ==================================
            // ALLOCATION INFORMATION
            // ==================================

            $table->foreignId('allocated_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamp('allocated_at')
                ->useCurrent();

            $table->foreignId('released_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamp('released_at')
                ->nullable();

            $table->foreignId('cancelled_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamp('cancelled_at')
                ->nullable();

            $table->text('cancellation_reason')
                ->nullable();

            $table->text('remarks')
                ->nullable();

            $table->timestamps();

            // ==================================
            // INDEXES
            // ==================================

            $table->index([
                'inventory_id',
                'status',
            ]);

            $table->index([
                'material_requisition_item_id',
                'status',
            ]);

            $table->index('allocated_at');
        });

        DB::statement('
            ALTER TABLE material_allocations
            ADD CONSTRAINT chk_allocation_quantities
            CHECK (
                allocated_quantity > 0
                AND released_quantity >= 0
                AND cancelled_quantity >= 0
                AND (
                    released_quantity + cancelled_quantity
                ) <= allocated_quantity
            )
        ');
    }

    public function down(): void
    {
        Schema::dropIfExists('material_allocations');
    }
};
