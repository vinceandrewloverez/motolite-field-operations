<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();

            $table->string('movement_code', 50)->unique();

            // ==================================
            // INVENTORY REFERENCE
            // ==================================

            $table->foreignId('inventory_id')
                ->constrained('inventories')
                ->restrictOnDelete();

            // ==================================
            // REQUISITION REFERENCES
            // ==================================

            $table->foreignId('material_requisition_id')
                ->nullable()
                ->constrained('material_requisitions')
                ->restrictOnDelete();

            $table->foreignId('material_requisition_item_id')
                ->nullable()
                ->constrained('material_requisition_items')
                ->restrictOnDelete();

            // ==================================
            // MOVEMENT TYPE
            // ==================================

            $table->enum('movement_type', [
                'stock_in',
                'stock_out',
                'adjustment_in',
                'adjustment_out',
                'reservation',
                'reservation_cancellation',
                'material_release',
                'material_return',
            ]);

            // ==================================
            // TRANSACTION QUANTITY
            // ==================================

            $table->decimal('quantity', 15, 4);

            // ==================================
            // STOCK BALANCE SNAPSHOTS
            // ==================================

            $table->decimal('on_hand_before', 15, 4);

            $table->decimal('on_hand_after', 15, 4);

            $table->decimal('reserved_before', 15, 4);

            $table->decimal('reserved_after', 15, 4);

            // ==================================
            // TRANSACTION INFORMATION
            // ==================================

            $table->string('reference_number', 100)
                ->nullable();

            $table->text('remarks')->nullable();

            $table->foreignId('performed_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamp('performed_at')
                ->useCurrent();

            $table->timestamps();

            // ==================================
            // INDEXES
            // ==================================

            $table->index([
                'inventory_id',
                'performed_at',
            ]);

            $table->index([
                'movement_type',
                'performed_at',
            ]);

            $table->index('reference_number');
        });

        // Prevent invalid transaction quantities.

        DB::statement('
            ALTER TABLE stock_movements
            ADD CONSTRAINT chk_stock_movement_quantity
            CHECK (quantity > 0)
        ');

        DB::statement('
            ALTER TABLE stock_movements
            ADD CONSTRAINT chk_stock_movement_balances
            CHECK (
                on_hand_before >= 0
                AND on_hand_after >= 0
                AND reserved_before >= 0
                AND reserved_after >= 0
                AND reserved_before <= on_hand_before
                AND reserved_after <= on_hand_after
            )
        ');
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
