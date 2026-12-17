<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ToolboxTalkAttendance extends Model
{
    use HasFactory;

    protected $table = 'toolbox_talk_attendances';

    protected $fillable = [
        'toolbox_talk_id',
        'worker_id',
        'participant_type',
        'participant_name',
        'position',
        'company',
        'attendance_status',
        'arrival_time',
        'departure_time',
        'remarks',
        'briefing_acknowledged',
        'acknowledged_at',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'briefing_acknowledged' => 'boolean',
            'acknowledged_at' => 'datetime',
        ];
    }

    public const ATTENDANCE_STATUSES = [
        'unmarked',
        'present',
        'absent',
        'late',
        'excused',
    ];

    public const PARTICIPANT_TYPES = [
        'worker',
        'visitor',
        'additional',
    ];

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function toolboxTalk(): BelongsTo
    {
        return $this->belongsTo(
            ToolboxTalk::class,
            'toolbox_talk_id'
        );
    }

    public function worker(): BelongsTo
    {
        return $this->belongsTo(
            Worker::class,
            'worker_id'
        );
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'recorded_by'
        );
    }

    // ==========================================
    // PARTICIPANT HELPERS
    // ==========================================

    public function isWorker(): bool
    {
        return $this->participant_type === 'worker';
    }

    public function isVisitor(): bool
    {
        return $this->participant_type === 'visitor';
    }

    public function isAdditionalParticipant(): bool
    {
        return $this->participant_type === 'additional';
    }

    // ==========================================
    // ATTENDANCE STATUS HELPERS
    // ==========================================

    public function isPresent(): bool
    {
        return $this->attendance_status === 'present';
    }

    public function isAbsent(): bool
    {
        return $this->attendance_status === 'absent';
    }

    public function isLate(): bool
    {
        return $this->attendance_status === 'late';
    }

    public function isExcused(): bool
    {
        return $this->attendance_status === 'excused';
    }

    public function isUnmarked(): bool
    {
        return $this->attendance_status === 'unmarked';
    }

    public function hasAttended(): bool
    {
        return in_array(
            $this->attendance_status,
            ['present', 'late'],
            true
        );
    }

    public function hasValidStatus(): bool
    {
        return in_array(
            $this->attendance_status,
            self::ATTENDANCE_STATUSES,
            true
        );
    }

    public function isAttendanceRecorded(): bool
    {
        return $this->hasValidStatus()
            && ! $this->isUnmarked();
    }

    // ==========================================
    // BRIEFING ACKNOWLEDGMENT
    // ==========================================

    public function hasAcknowledgedBriefing(): bool
    {
        return $this->hasAttended()
            && $this->briefing_acknowledged
            && $this->acknowledged_at !== null;
    }

    // ==========================================
    // PARTICIPANT VALIDATION
    // ==========================================

    public function hasValidParticipant(): bool
    {
        if (
            ! in_array(
                $this->participant_type,
                self::PARTICIPANT_TYPES,
                true
            )
        ) {
            return false;
        }

        if (! filled($this->participant_name)) {
            return false;
        }

        if ($this->isWorker()) {
            return $this->worker_id !== null
                && $this->worker()->exists();
        }

        return $this->worker_id === null;
    }

    // ==========================================
    // DISPLAY HELPERS
    // ==========================================

    public function statusLabel(): string
    {
        return match ($this->attendance_status) {
            'present' => 'Present',
            'absent' => 'Absent',
            'late' => 'Late',
            'excused' => 'Excused',
            default => 'Unmarked',
        };
    }
}
