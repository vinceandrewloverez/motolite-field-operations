<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workers', function (Blueprint $table) {
            $table->id();

            $table->string('worker_code', 50)->unique();

            // Personal information
            $table->string('first_name', 100);
            $table->string('middle_name', 100)->nullable();
            $table->string('last_name', 100);
            $table->string('contact_number', 30)->nullable();

            // Work information
            $table->string('position', 100);

            // QR attendance identifier
            $table->uuid('qr_token')->unique();

            $table->boolean('is_active')
                ->default(true)
                ->index();

            $table->timestamps();

            $table->index(['last_name', 'first_name']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workers');
    }
};
