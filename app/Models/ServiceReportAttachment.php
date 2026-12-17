<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Storage;
use Throwable;

class ServiceReportAttachment extends Model
{
    use HasFactory, SoftDeletes;

    public const TYPE_PHOTO = 'photo';
    public const TYPE_SIGNATURE = 'signature';
    public const TYPE_DOCUMENT = 'document';

    public const TYPES = [
        self::TYPE_PHOTO,
        self::TYPE_SIGNATURE,
        self::TYPE_DOCUMENT,
    ];

    public const COMPRESSIBLE_MIME_TYPES = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    // Storage path, revision, signature role, ownership and compression
    // metadata must be assigned explicitly by the attachment service.
    // The generated active_signature_role column is never writable.
    protected $fillable = [
        'caption',
        'sort_order',
        'captured_at',
    ];

    protected function casts(): array
    {
        return [
            'revision' => 'integer',
            'file_size' => 'integer',
            'original_file_size' => 'integer',
            'sort_order' => 'integer',
            'image_width' => 'integer',
            'image_height' => 'integer',

            'captured_at' => 'datetime',
            'is_compressed' => 'boolean',
            'compressed_at' => 'datetime',
            'deleted_at' => 'datetime',
        ];
    }

    // ==========================================
    // RELATIONSHIPS
    // ==========================================

    public function serviceReport(): BelongsTo
    {
        return $this->belongsTo(ServiceReport::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function compressor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'compressed_by');
    }

    // ==========================================
    // QUERY SCOPES
    // ==========================================

    public function scopePhotos(Builder $query): Builder
    {
        return $query->where('attachment_type', self::TYPE_PHOTO);
    }

    public function scopeSignatures(Builder $query): Builder
    {
        return $query->where('attachment_type', self::TYPE_SIGNATURE);
    }

    public function scopeForRevision(Builder $query, int $revision): Builder
    {
        return $query->where('revision', $revision);
    }

    // ==========================================
    // ATTACHMENT AND REVISION HELPERS
    // ==========================================

    public function isPhoto(): bool
    {
        return $this->attachment_type === self::TYPE_PHOTO;
    }

    public function isSignature(): bool
    {
        return $this->attachment_type === self::TYPE_SIGNATURE;
    }

    public function isDocument(): bool
    {
        return $this->attachment_type === self::TYPE_DOCUMENT;
    }

    public function isImage(): bool
    {
        return str_starts_with($this->mime_type ?? '', 'image/');
    }

    public function hasValidAttachmentType(): bool
    {
        return in_array($this->attachment_type, self::TYPES, true);
    }

    public function belongsToRevision(int $revision): bool
    {
        return (int) $this->revision === $revision;
    }

    public function isCurrentRevision(): bool
    {
        return $this->serviceReport !== null
            && $this->belongsToRevision((int) $this->serviceReport->revision);
    }

    public function isSignatureFor(string $role, int $revision): bool
    {
        return ! $this->trashed()
            && $this->isSignature()
            && $this->belongsToRevision($revision)
            && $this->signature_role === $role;
    }

    // ==========================================
    // STORAGE HELPERS
    // ==========================================

    public function fileExists(): bool
    {
        if (! filled($this->disk) || ! filled($this->file_path)) {
            return false;
        }

        try {
            return Storage::disk($this->disk)->exists($this->file_path);
        } catch (Throwable) {
            return false;
        }
    }

    // ==========================================
    // MANUAL PHOTO COMPRESSION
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

    public function savedBytes(): int
    {
        if (! $this->is_compressed || ! $this->original_file_size) {
            return 0;
        }

        return max(
            0,
            $this->original_file_size - $this->file_size
        );
    }

    public function compressionPercentage(): float
    {
        if (! $this->is_compressed || ! $this->original_file_size) {
            return 0.0;
        }

        return round(
            ($this->savedBytes() / $this->original_file_size) * 100,
            2
        );
    }

    // ==========================================
    // DISPLAY HELPERS
    // ==========================================

    public function formattedFileSize(): string
    {
        return $this->formatBytes((int) $this->file_size);
    }

    public function formattedOriginalFileSize(): string
    {
        return $this->formatBytes(
            (int) ($this->original_file_size ?? $this->file_size)
        );
    }

    public function formattedSavedSize(): string
    {
        return $this->formatBytes($this->savedBytes());
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes >= 1073741824) {
            return number_format($bytes / 1073741824, 2).' GB';
        }

        if ($bytes >= 1048576) {
            return number_format($bytes / 1048576, 2).' MB';
        }

        if ($bytes >= 1024) {
            return number_format($bytes / 1024, 2).' KB';
        }

        return $bytes.' B';
    }
}
