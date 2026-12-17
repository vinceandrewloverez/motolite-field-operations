<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('project_documents', function (Blueprint $table) {

            // Current or superseded document
            $table->boolean('is_active')->default(true);

            // Document revision number
            $table->unsignedInteger('revision')->default(1);

            // Reference to the previous document
            $table->foreignId('replaces_document_id')
                ->nullable()
                ->constrained('project_documents')
                ->restrictOnDelete();

            // Date the document was replaced
            $table->timestamp('superseded_at')->nullable();

            $table->index([
                'project_id',
                'document_type',
                'is_active',
            ]);
        });
    }

    public function down(): void
    {
        Schema::table('project_documents', function (Blueprint $table) {

            $table->dropForeign(['replaces_document_id']);

            $table->dropIndex([
                'project_id',
                'document_type',
                'is_active',
            ]);

            $table->dropColumn([
                'is_active',
                'revision',
                'replaces_document_id',
                'superseded_at',
            ]);
        });
    }
};
