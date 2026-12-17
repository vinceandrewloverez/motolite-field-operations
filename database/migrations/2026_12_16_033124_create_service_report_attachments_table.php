<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('service_report_attachments', function (Blueprint $table) {
            $table->id();

            $table->foreignId('service_report_id')
                ->constrained('service_reports')
                ->restrictOnDelete();

            $table->enum('attachment_type', [
                'photo',
                'signature',
                'document',
            ])->default('photo');

            // Keep evidence associated with the revision in which it
            // was recorded. Signatures must not silently carry over
            // to a later revision.
            $table->unsignedInteger('revision')->default(1);
            $table->string('signature_role', 60)->nullable();

            $table->foreignId('uploaded_by')
                ->constrained('users')
                ->restrictOnDelete();

            $table->string('original_filename', 255);
            $table->string('disk', 50)->default('local');
            $table->string('file_path', 1024);
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('file_size');

            $table->string('caption', 500)->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->unsignedInteger('image_width')->nullable();
            $table->unsignedInteger('image_height')->nullable();
            $table->timestamp('captured_at')->nullable();

            // Support the existing manual photo compression policy.
            // These fields do not automatically compress any files.
            $table->unsignedBigInteger('original_file_size')->nullable();
            $table->boolean('is_compressed')->default(false);
            $table->timestamp('compressed_at')->nullable();

            $table->foreignId('compressed_by')
                ->nullable()
                ->constrained('users')
                ->restrictOnDelete();

            $table->timestamps();
            $table->softDeletes();

            // At most one active signature per role and report revision.
            // Photos/documents and retained deleted signature entries
            // generate NULL and do not conflict with each other.
            $table->string('active_signature_role', 60)
                ->nullable()
                ->storedAs("CASE WHEN attachment_type = 'signature' AND deleted_at IS NULL THEN signature_role ELSE NULL END");

            $table->unique(
                ['service_report_id', 'revision', 'active_signature_role'],
                'sr_att_one_active_signature'
            );

            $table->index(
                ['service_report_id', 'attachment_type', 'sort_order'],
                'sr_att_report_type_sort'
            );

            $table->index(
                ['attachment_type', 'is_compressed', 'created_at'],
                'sr_att_compression_lookup'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_report_attachments');
    }
};
