<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('project_stage_logs', function (Blueprint $table) {
            $table->enum('action', [
                'registered',
                'advanced',
                'held',
                'resumed',
                'completed',
                'design_handover_accepted',
                'design_handover_returned',
                'design_handover_invalidated',
            ])->change();
        });
    }

    public function down(): void
    {
        $originalActions = [
            'registered',
            'advanced',
            'held',
            'resumed',
            'completed',
        ];

        if (
            DB::table('project_stage_logs')
                ->whereNotIn('action', $originalActions)
                ->exists()
        ) {
            throw new \RuntimeException(
                'Rollback blocked: design handover logs exist.'
            );
        }

        Schema::table('project_stage_logs', function (Blueprint $table) {
            $table->enum('action', [
                'registered',
                'advanced',
                'held',
                'resumed',
                'completed',
            ])->change();
        });
    }
};