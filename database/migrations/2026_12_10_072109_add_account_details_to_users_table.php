<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'password')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('password')
                    ->nullable()
                    ->after('email_verified_at');
            });
        }

        Schema::table('users', function (Blueprint $table) {
            $table->string('first_name')
                ->nullable()
                ->after('id');

            $table->string('last_name')
                ->nullable()
                ->after('first_name');

            $table->boolean('must_change_password')
                ->default(false)
                ->after('password');

            $table->timestamp('password_changed_at')
                ->nullable()
                ->after('must_change_password');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'first_name',
                'last_name',
                'must_change_password',
                'password_changed_at',
            ]);
        });
    }
};
