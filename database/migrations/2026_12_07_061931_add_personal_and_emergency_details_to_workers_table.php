<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('workers', function (Blueprint $table) {

            // Employment information

            $table->string('company', 255)
                ->nullable()
                ->after('position');

            $table->string('mobile_number', 30)
                ->nullable()
                ->after('company');

            // Worker ID photograph

            $table->string('photo_path', 255)
                ->nullable()
                ->after('mobile_number');

            // Emergency contact information

            $table->string('emergency_first_name', 100)
                ->nullable()
                ->after('photo_path');

            $table->string('emergency_middle_name', 100)
                ->nullable()
                ->after('emergency_first_name');

            $table->string('emergency_last_name', 100)
                ->nullable()
                ->after('emergency_middle_name');

            $table->string('emergency_contact_number', 30)
                ->nullable()
                ->after('emergency_last_name');

            $table->string('emergency_relationship', 100)
                ->nullable()
                ->after('emergency_contact_number');

            $table->index('company');
        });
    }

    public function down(): void
    {
        Schema::table('workers', function (Blueprint $table) {

            $table->dropIndex(['company']);

            $table->dropColumn([
                'company',
                'mobile_number',
                'photo_path',
                'emergency_first_name',
                'emergency_middle_name',
                'emergency_last_name',
                'emergency_contact_number',
                'emergency_relationship',
            ]);
        });
    }
};
