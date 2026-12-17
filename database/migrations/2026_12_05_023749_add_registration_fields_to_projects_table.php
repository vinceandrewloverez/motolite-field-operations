<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->text('site_address')->nullable();

            $table->enum('site_type', [
                'Ground-mount',
                'Rooftop (Commercial)',
                'Rooftop (Residential)',
                'Carport',
                'Floating PV',
                'Hybrid / BESS',
            ])->nullable();

            $table->enum('client_segment', [
                'Residential',
                'Small Commercial',
                'Commercial',
                'Industrial',
            ])->nullable();
        });

        Schema::create('project_sequences', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('last_number')->default(0);
        });

        $lastNumber = DB::table('projects')
            ->pluck('project_code')
            ->reduce(function ($max, $code) {
                if (preg_match('/^PRJ-(?:\d{4}-)?(\d+)$/', $code, $matches)) {
                    return max($max, (int) $matches[1]);
                }

                return $max;
            }, 0);

        DB::table('project_sequences')->insert([
            'id' => 1,
            'last_number' => $lastNumber,
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('project_sequences');

        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn([
                'site_address',
                'site_type',
                'client_segment',
            ]);
        });
    }
};
