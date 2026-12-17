<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('service_report_activities', function (Blueprint $table) {
            $table->id();

            $table->foreignId('service_report_id')
                ->constrained('service_reports')
                ->restrictOnDelete();

            // Actual work performed on a daily service report.
            // These records do not represent warehouse stock movements.
            $table->string('activity_name', 255);
            $table->longText('description')->nullable();
            $table->decimal('quantity', 15, 4)->nullable();
            $table->string('unit', 50)->nullable();
            $table->longText('accomplishment')->nullable();
            $table->longText('remarks')->nullable();
            $table->unsignedInteger('sort_order')->default(0);

            $table->timestamps();

            $table->index(
                ['service_report_id', 'sort_order'],
                'sra_report_sort_order'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_report_activities');
    }
};
