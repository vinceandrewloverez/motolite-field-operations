<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Storage;

class ToolboxTalkAttachment extends Model
{
    use HasFactory, SoftDeletes;

    protected $table = 'toolbox_talk_attachments';

    protected $fillable = [
        'toolbox_talk_id',
        'attachment_type',
        'original_filename',
        'disk',
        'file_path',
        'mime_type',
        'file_size',
        'caption',
        'sort_order',
        'image_width',
        'image_height',
        'captured_at',
        'original_file_size',
        'is_compressed',
        'compressed_at',
        'compressed_by',
        'uploaded_by',
    ];

    protected function casts(): array
    {
        return [
            'file_size' => 'integer',
            'original_file_size' => 'integer',
            'sort_order' => 'integer',
            'image_width' => 'integer',
            'image_height' => 'integer',

            'is_compressed' => 'boolean',

            'captured_at' => 'datetime',
            'compressed_at' => 'datetime',
        ];
    }

    public const ATTACHMENT_TYPES = [
        'photo',
        'document',
        'signature',
        'other',
    ];

    public const COMPRESSIBLE_MIME_TYPES = [
        'image/jpeg',
        'image/png',
        'image/webp',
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

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'uploaded_by'
        );
    }

    public function compressor(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'compressed_by'
        );
    }

    // ==========================================
    // ATTACHMENT TYPE HELPERS
    // ==========================================

    public function isPhoto(): bool
    {
        return $this->attachment_type === 'photo';
    }

    public function isDocument(): bool
    {
        return $this->attachment_type === 'document';
    }

    public function isSignature(): bool
    {
        return $this->attachment_type === 'signature';
    }

    public function isImage(): bool
    {
        return str_starts_with(
            $this->mime_type ?? '',
            'image/'
        );
    }

    public function hasValidAttachmentType(): bool
    {
        return in_array(
            $this->attachment_type,
            self::ATTACHMENT_TYPES,
            true
        );
    }

    // ==========================================
    // STORAGE HELPERS
    // ==========================================

    public function fileExists(): bool
    {
        if (
            ! filled($this->disk) ||
            ! filled($this->file_path)
        ) {
            return false;
        }

        return Storage::disk($this->disk)
            ->exists($this->file_path);
    }

    public function formattedFileSize(): string
    {
        return $this->formatBytes(
            (int) $this->file_size
        );
    }

    public function formattedOriginalFileSize(): string
    {
        return $this->formatBytes(
            (int) (
                $this->original_file_size
                ?? $this->file_size
            )
        );
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes >= 1073741824) {
            return number_format(
                $bytes / 1073741824,
                2
            ).' GB';
        }

        if ($bytes >= 1048576) {
            return number_format(
                $bytes / 1048576,
                2
            ).' MB';
        }

        if ($bytes >= 1024) {
            return number_format(
                $bytes / 1024,
                2
            ).' KB';
        }

        return $bytes.' B';
    }

    // ==========================================
    // COMPRESSION ELIGIBILITY
    // ==========================================

    public function isOlderThanThreeMonths(): bool
    {
        return $this->created_at !== null
            && $this->created_at->lessThanOrEqualTo(
                now()->subMonthsNoOverflow(3)
            );
    }

    public function isCompressionSupported(): bool
    {
        return in_array(
            $this->mime_type,
            self::COMPRESSIBLE_MIME_TYPES,
            true
        );
    }

    public function canBeCompressed(): bool
    {
        return ! $this->trashed()
            && $this->isPhoto()
            && $this->isImage()
            && ! $this->is_compressed
            && $this->isOlderThanThreeMonths()
            && $this->isCompressionSupported()
            && $this->fileExists();
    }

    public function compressionEligibleAt(): ?string
    {
        return $this->created_at
            ?->copy()
            ->addMonthsNoOverflow(3)
            ->toDateTimeString();
    }

    // ==========================================
    // COMPRESSION STATISTICS
    // ==========================================

    public function savedBytes(): int
    {
        if (
            ! $this->is_compressed ||
            ! $this->original_file_size
        ) {
            return 0;
        }

        return max(
            0,
            $this->original_file_size
                - $this->file_size
        );
    }

    public function compressionPercentage(): float
    {
        if (
            ! $this->is_compressed ||
            ! $this->original_file_size
        ) {
            return 0;
        }

        return round(
            ($this->savedBytes()
                / $this->original_file_size) * 100,
            2
        );
    }

    public function formattedSavedSize(): string
    {
        return $this->formatBytes(
            $this->savedBytes()
        );
    }
}
