<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_bom_items', function (Blueprint $table) {
            $table->id();

            // Project Reference
            $table->foreignId('project_id')
                ->constrained('projects')
                ->restrictOnDelete();

            // Original BOM Document
            $table->foreignId('project_document_id')
                ->constrained('project_documents')
                ->restrictOnDelete();

            // Extracted Material Information
            $table->string('material_code')->nullable();
            $table->text('description');
            $table->decimal('quantity', 15, 4);
            $table->string('unit', 50);

            // Original Excel Row
            $table->unsignedInteger('source_row');

            // Material Code Validation
            $table->boolean('is_manual_pr')->default(false);
            $table->boolean('is_verified')->default(false);

            $table->timestamps();

            // Database Indexes
            $table->index('material_code');
            $table->index('project_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_bom_items');
    }
};
