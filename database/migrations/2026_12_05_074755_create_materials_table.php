<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('materials', function (Blueprint $table) {
            $table->id();

            // Official GEMI material identification
            $table->string('material_code', 50)->unique();
            $table->text('description')->nullable();

            // Material classification
            $table->string('material_type', 20)->nullable();
            $table->string('material_group', 50)->nullable();
            $table->string('material_group_description', 255)->nullable();

            // Unit of measurement
            $table->string('unit', 20)->nullable();

            // Material availability for system use
            $table->boolean('is_active')->default(true);

            // Data quality validation
            $table->boolean('requires_review')->default(false);
            $table->text('review_reason')->nullable();

            // Import tracking
            $table->string('source')->default('GEMI');
            $table->timestamp('imported_at')->nullable();

            $table->timestamps();

            $table->index('material_type');
            $table->index('material_group');
            $table->index('is_active');
            $table->index('requires_review');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('materials');
    }
};
