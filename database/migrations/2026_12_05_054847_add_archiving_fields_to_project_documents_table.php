<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('project_documents', function (Blueprint $table) {

            $table->timestamp('archived_at')
                ->nullable();

            $table->foreignId('archived_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->text('archive_reason')
                ->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('project_documents', function (Blueprint $table) {

            $table->dropForeign(['archived_by']);

            $table->dropColumn([
                'archived_at',
                'archived_by',
                'archive_reason',
            ]);
        });
    }
};
