<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventories', function (Blueprint $table) {
            $table->id();

            // Material Master reference

            $table->foreignId('material_id')
                ->unique()
                ->constrained('materials')
                ->restrictOnDelete();

            // Stock quantities

            $table->decimal('on_hand_quantity', 15, 4)
                ->default(0);

            $table->decimal('reserved_quantity', 15, 4)
                ->default(0);

            $table->decimal('reorder_level', 15, 4)
                ->nullable();

            // Warehouse information

            $table->string('storage_location', 255)
                ->nullable();

            $table->text('remarks')
                ->nullable();

            // Inventory tracking

            $table->timestamp('last_stock_in_at')
                ->nullable();

            $table->timestamp('last_stock_out_at')
                ->nullable();

            $table->timestamp('last_counted_at')
                ->nullable();

            $table->foreignId('updated_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamps();
        });

        // Prevent invalid stock balances.

        DB::statement('
            ALTER TABLE inventories
            ADD CONSTRAINT chk_inventory_on_hand
            CHECK (on_hand_quantity >= 0)
        ');

        DB::statement('
            ALTER TABLE inventories
            ADD CONSTRAINT chk_inventory_reserved
            CHECK (
                reserved_quantity >= 0
                AND reserved_quantity <= on_hand_quantity
            )
        ');

        DB::statement('
            ALTER TABLE inventories
            ADD CONSTRAINT chk_inventory_reorder
            CHECK (
                reorder_level IS NULL
                OR reorder_level >= 0
            )
        ');
    }

    public function down(): void
    {
        Schema::dropIfExists('inventories');
    }
};
