
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('toolbox_talk_attachments', function (Blueprint $table) {
            $table->id();

            // TOOLBOX TALK RELATIONSHIP
            $table->foreignId('toolbox_talk_id')
                ->constrained('toolbox_talks')
                ->restrictOnDelete();

            // ATTACHMENT INFORMATION
            $table->string('attachment_type', 30)
                ->default('photo');

            $table->string('original_filename', 255);

            $table->string('disk', 50)
                ->default('local');

            $table->string('file_path', 500);

            $table->string('mime_type', 100);

            $table->unsignedBigInteger('file_size');

            $table->text('caption')->nullable();

            $table->unsignedInteger('sort_order')
                ->default(0);

            // PHOTO METADATA
            $table->unsignedInteger('image_width')
                ->nullable();

            $table->unsignedInteger('image_height')
                ->nullable();

            $table->timestamp('captured_at')
                ->nullable();

            // COMPRESSION TRACKING
            $table->unsignedBigInteger('original_file_size')
                ->nullable();

            $table->boolean('is_compressed')
                ->default(false);

            $table->timestamp('compressed_at')
                ->nullable();

            $table->foreignId('compressed_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            // UPLOAD AUDIT
            $table->foreignId('uploaded_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamps();

            $table->softDeletes();

            // QUERY PERFORMANCE
            $table->index([
                'toolbox_talk_id',
                'attachment_type',
            ], 'toolbox_attachment_type_index');

            $table->index([
                'is_compressed',
                'created_at',
            ], 'toolbox_attachment_compression_index');

            $table->unique([
                'disk',
                'file_path',
            ], 'toolbox_attachment_path_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('toolbox_talk_attachments');
    }
};
