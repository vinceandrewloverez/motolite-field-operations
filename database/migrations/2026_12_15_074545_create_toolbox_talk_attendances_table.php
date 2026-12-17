
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('toolbox_talk_attendances', function (Blueprint $table) {
            $table->id();

            // TOOLBOX TALK RELATIONSHIP
            $table->foreignId('toolbox_talk_id')
                ->constrained('toolbox_talks')
                ->restrictOnDelete();

            // EXISTING WORKER RELATIONSHIP
            $table->foreignId('worker_id')
                ->nullable()
                ->constrained('workers')
                ->restrictOnDelete();

            // PARTICIPANT INFORMATION
            $table->string('participant_type', 30)
                ->default('worker');

            $table->string('participant_name', 255);

            $table->string('position', 150)
                ->nullable();

            $table->string('company', 255)
                ->nullable();

            // ATTENDANCE
            $table->string('attendance_status', 30)
                ->default('unmarked');

            $table->time('arrival_time')
                ->nullable();

            $table->time('departure_time')
                ->nullable();

            $table->text('remarks')
                ->nullable();

            // ATTENDANCE CONFIRMATION
            $table->boolean('briefing_acknowledged')
                ->default(false);

            $table->timestamp('acknowledged_at')
                ->nullable();

            // AUDIT INFORMATION
            $table->foreignId('recorded_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamps();

            // PREVENT DUPLICATE WORKER ATTENDANCE
            $table->unique(
                ['toolbox_talk_id', 'worker_id'],
                'toolbox_worker_attendance_unique'
            );

            // QUERY PERFORMANCE
            $table->index([
                'toolbox_talk_id',
                'attendance_status',
            ]);

            $table->index([
                'worker_id',
                'attendance_status',
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('toolbox_talk_attendances');
    }
};
