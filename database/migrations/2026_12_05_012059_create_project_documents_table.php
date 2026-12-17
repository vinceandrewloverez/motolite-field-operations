<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_documents', function (Blueprint $table) {
            $table->id();

            // Project Reference
            $table->foreignId('project_id')
                ->constrained('projects')
                ->restrictOnDelete();

            // Document Classification
            $table->enum('document_type', [
                'proposal',
                'bom',
                'plans_drawings',
            ]);

            $table->string('title');

            // File Information
            $table->string('original_name');
            $table->string('file_path');
            $table->string('mime_type')->nullable();
            $table->unsignedBigInteger('file_size');

            // Document Information
            $table->text('remarks')->nullable();

            // Uploader
            $table->foreignId('uploaded_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

            $table->index([
                'project_id',
                'document_type',
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_documents');
    }
};
