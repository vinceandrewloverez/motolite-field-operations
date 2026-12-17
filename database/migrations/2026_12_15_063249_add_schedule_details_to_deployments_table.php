<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deployments', function (Blueprint $table) {
            $table->json('working_dates')->nullable();
            $table->string('vehicle_type', 100)->nullable();
            $table->string('vehicle_plate_number', 30)->nullable();
            $table->string('driver_name', 150)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('deployments', function (Blueprint $table) {
            $table->dropColumn([
                'working_dates',
                'vehicle_type',
                'vehicle_plate_number',
                'driver_name',
            ]);
        });
    }
};
