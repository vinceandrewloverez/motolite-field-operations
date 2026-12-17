<?php

namespace App\Http\Controllers;

use App\Models\ToolboxTalk;
use App\Models\ToolboxTalkAttachment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class ToolboxTalkAttachmentController extends Controller
{
    private const DISK = 'local';

    private const MAX_ATTACHMENTS = 30;

    // ==========================================
    // UPLOAD PHOTO EVIDENCE
    // ==========================================

    public function store(
        Request $request,
        ToolboxTalk $toolboxTalk
    ) {
        $user = $request->user();

        $this->ensureAccess($user, $toolboxTalk);

        $validated = $request->validate([
            'files' => [
                'required',
                'array',
                'min:1',
                'max:10',
            ],

            'files.*' => [
                'required',
                'file',
                'image',
                'mimes:jpg,jpeg,png,webp',
                'max:10240',
                'dimensions:max_width=12000,max_height=12000',
            ],

            'caption' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        $storedPaths = [];

        try {
            DB::transaction(function () use (
                $request,
                $toolboxTalk,
                $user,
                $validated,
                &$storedPaths
            ) {
                $talk = ToolboxTalk::query()
                    ->lockForUpdate()
                    ->findOrFail($toolboxTalk->id);

                $this->ensureAccess($user, $talk);

                $this->ensureEditable($talk);

                $files = $request->file('files');

                $existingCount = $talk
                    ->attachments()
                    ->count();

                if (
                    $existingCount + count($files)
                    > self::MAX_ATTACHMENTS
                ) {
                    $this->fail(
                        'files',
                        'A maximum of 30 attachments is allowed per Toolbox Talk.'
                    );
                }

                $sortOrder = (int) $talk
                    ->attachments()
                    ->max('sort_order');

                foreach ($files as $file) {
                    $mime = $file->getMimeType();

                    $extension = match ($mime) {
                        'image/jpeg' => 'jpg',
                        'image/png' => 'png',
                        'image/webp' => 'webp',
                        default => null,
                    };

                    if (! $extension) {
                        $this->fail(
                            'files',
                            'Unsupported image format.'
                        );
                    }

                    $filename = Str::uuid()
                        .'.'.$extension;

                    $directory = sprintf(
                        'toolbox-talks/%d/photos',
                        $talk->id
                    );

                    $dimensions = @getimagesize(
                        $file->getRealPath()
                    );

                    if ($dimensions === false) {
                        $this->fail(
                            'files',
                            'The uploaded image is invalid.'
                        );
                    }

                    $path = $file->storeAs(
                        $directory,
                        $filename,
                        self::DISK
                    );

                    if (! $path) {
                        $this->fail(
                            'files',
                            'Unable to store the uploaded image.'
                        );
                    }

                    $storedPaths[] = $path;

                    $size = Storage::disk(self::DISK)
                        ->size($path);

                    $sortOrder++;

                    $talk->attachments()->create([
                        'attachment_type' => 'photo',

                        'original_filename' => Str::limit(
                            basename(
                                $file->getClientOriginalName()
                            ),
                            255,
                            ''
                        ),

                        'disk' => self::DISK,

                        'file_path' => $path,

                        'mime_type' => $mime,

                        'file_size' => $size,

                        'original_file_size' => $size,

                        'caption' => $validated['caption'] ?? null,

                        'sort_order' => $sortOrder,

                        'image_width' => $dimensions[0] ?? null,

                        'image_height' => $dimensions[1] ?? null,

                        'is_compressed' => false,

                        'uploaded_by' => $user->id,
                    ]);
                }
            });
        } catch (Throwable $exception) {
            foreach ($storedPaths as $path) {
                try {
                    Storage::disk(self::DISK)
                        ->delete($path);
                } catch (Throwable $cleanupException) {
                    report($cleanupException);
                }
            }

            throw $exception;
        }

        return back()->with(
            'success',
            'Photo evidence uploaded successfully.'
        );
    }

    // ==========================================
    // VIEW ATTACHMENT
    // ==========================================

    public function show(
        Request $request,
        ToolboxTalk $toolboxTalk,
        ToolboxTalkAttachment $attachment
    ) {
        $this->ensureAccess(
            $request->user(),
            $toolboxTalk
        );

        $attachment = $this->resolveAttachment(
            $toolboxTalk,
            $attachment
        );

        $this->ensureFileExists($attachment);

        return Storage::disk($attachment->disk)
            ->response(
                $attachment->file_path,
                null,
                [
                    'Content-Type' => $attachment->mime_type,

                    'X-Content-Type-Options' => 'nosniff',

                    'Cache-Control' => 'private, no-store',
                ]
            );
    }

    // ==========================================
    // DOWNLOAD ATTACHMENT
    // ==========================================

    public function download(
        Request $request,
        ToolboxTalk $toolboxTalk,
        ToolboxTalkAttachment $attachment
    ) {
        $this->ensureAccess(
            $request->user(),
            $toolboxTalk
        );

        $attachment = $this->resolveAttachment(
            $toolboxTalk,
            $attachment
        );

        $this->ensureFileExists($attachment);

        return Storage::disk($attachment->disk)
            ->download(
                $attachment->file_path,
                $attachment->original_filename,
                [
                    'Content-Type' => $attachment->mime_type,

                    'X-Content-Type-Options' => 'nosniff',

                    'Cache-Control' => 'private, no-store',
                ]
            );
    }

    // ==========================================
    // UPDATE PHOTO CAPTION
    // ==========================================

    public function update(
        Request $request,
        ToolboxTalk $toolboxTalk,
        ToolboxTalkAttachment $attachment
    ) {
        $user = $request->user();

        $this->ensureAccess($user, $toolboxTalk);

        $validated = $request->validate([
            'caption' => [
                'nullable',
                'string',
                'max:2000',
            ],
        ]);

        DB::transaction(function () use (
            $toolboxTalk,
            $attachment,
            $validated,
            $user
        ) {
            $talk = ToolboxTalk::query()
                ->lockForUpdate()
                ->findOrFail($toolboxTalk->id);

            $this->ensureAccess($user, $talk);

            $this->ensureEditable($talk);

            $record = $this->resolveAttachment(
                $talk,
                $attachment
            );

            $record->update([
                'caption' => $validated['caption'] ?? null,
            ]);
        });

        return back()->with(
            'success',
            'Photo caption updated.'
        );
    }

    // ==========================================
    // REMOVE DRAFT ATTACHMENT
    // ==========================================

    public function destroy(
        Request $request,
        ToolboxTalk $toolboxTalk,
        ToolboxTalkAttachment $attachment
    ) {
        $user = $request->user();

        $this->ensureAccess($user, $toolboxTalk);

        DB::transaction(function () use (
            $toolboxTalk,
            $attachment,
            $user
        ) {
            $talk = ToolboxTalk::query()
                ->lockForUpdate()
                ->findOrFail($toolboxTalk->id);

            $this->ensureAccess($user, $talk);

            $this->ensureEditable($talk);

            $record = $this->resolveAttachment(
                $talk,
                $attachment
            );

            // Preserve historical file and metadata.
            // Soft deletion hides the attachment.
            $record->delete();
        });

        return back()->with(
            'success',
            'Attachment removed from the draft.'
        );
    }

    // ==========================================
    // ATTACHMENT OWNERSHIP
    // ==========================================

    private function resolveAttachment(
        ToolboxTalk $talk,
        ToolboxTalkAttachment $attachment
    ): ToolboxTalkAttachment {
        return $talk->attachments()
            ->findOrFail($attachment->id);
    }

    private function ensureFileExists(
        ToolboxTalkAttachment $attachment
    ): void {
        abort_unless(
            $attachment->disk === self::DISK
            && $attachment->fileExists(),
            404,
            'Attachment file not found.'
        );
    }

    // ==========================================
    // ROLE AND ACCESS CONTROL
    // ==========================================

    private function role(User $user): string
    {
        return $user->role instanceof \BackedEnum
            ? (string) $user->role->value
            : (string) $user->role;
    }

    private function ensureAccess(
        User $user,
        ToolboxTalk $talk
    ): void {
        $role = $this->role($user);

        abort_unless(
            in_array(
                $role,
                ['planner', 'foreman'],
                true
            ),
            403
        );

        if ($role === 'planner') {
            return;
        }

        if ($talk->isGeneralToolbox()) {
            abort_unless(
                (int) $talk->created_by
                    === (int) $user->id,
                403
            );

            return;
        }

        abort_unless(
            $talk->deployment !== null
            && (int) $talk->deployment->foreman_id
                === (int) $user->id,
            403
        );
    }

    private function ensureEditable(
        ToolboxTalk $talk
    ): void {
        if (! $talk->isEditable()) {
            $this->fail(
                'attachment',
                'Submitted Toolbox Talk attachments cannot be modified.'
            );
        }
    }

    private function fail(
        string $field,
        string $message
    ): never {
        throw ValidationException::withMessages([
            $field => $message,
        ]);
    }
}
