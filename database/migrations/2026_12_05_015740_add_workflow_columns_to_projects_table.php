<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {

            $table->string('current_stage', 50)
                ->default('registration')
                ->after('status');

            $table->text('hold_reason')
                ->nullable()
                ->after('current_stage');

            $table->timestamp('held_at')
                ->nullable()
                ->after('hold_reason');

            $table->string('status_before_hold', 50)
                ->nullable()
                ->after('held_at');

            $table->index('current_stage');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropIndex(['current_stage']);

            $table->dropColumn([
                'current_stage',
                'hold_reason',
                'held_at',
                'status_before_hold',
            ]);
        });
    }
};
