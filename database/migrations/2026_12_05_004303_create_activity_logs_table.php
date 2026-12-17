<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();

            $table->foreignId('user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->string('user_name')->nullable();
            $table->string('username')->nullable();
            $table->string('role')->nullable();

            $table->enum('action', [
                'login',
                'logout',
                'create',
                'update',
                'delete',
            ]);

            $table->string('module');
            $table->text('description');
            $table->string('ip_address', 45)->nullable();

            $table->timestamps();

            $table->index(['action', 'created_at']);
            $table->index('module');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
    }
};
