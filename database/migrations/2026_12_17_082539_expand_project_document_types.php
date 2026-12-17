<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('project_documents', function (Blueprint $table) {
            $table->string('document_type', 50)->change();

            $table->string('review_status', 30)
                ->default('pending');

            $table->foreignId('reviewed_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamp('reviewed_at')
                ->nullable();

            $table->text('review_remarks')
                ->nullable();
        });
    }

    public function down(): void
    {
        $legacyTypes = [
            'proposal',
            'bom',
            'plans_drawings',
        ];

        if (
            DB::table('project_documents')
                ->whereNotIn('document_type', $legacyTypes)
                ->exists()
        ) {
            throw new \RuntimeException(
                'Rollback blocked: additional document types exist.'
            );
        }

        Schema::table('project_documents', function (Blueprint $table) {
            $table->dropForeign(['reviewed_by']);

            $table->dropColumn([
                'review_status',
                'reviewed_by',
                'reviewed_at',
                'review_remarks',
            ]);

            $table->enum('document_type', [
                'proposal',
                'bom',
                'plans_drawings',
            ])->change();
        });
    }
};