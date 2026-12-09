<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("
            ALTER TABLE material_requisition_items
            MODIFY COLUMN availability_status ENUM(
                'pending',
                'available',
                'partially_available',
                'unavailable',
                'manual_procurement',
                'requires_review',
                'allocated'
            ) NOT NULL DEFAULT 'pending'
        ");
    }

    public function down(): void
    {
        $hasNewStatuses = DB::table(
            'material_requisition_items'
        )->whereIn('availability_status', [
            'requires_review',
            'allocated',
        ])->exists();

        if ($hasNewStatuses) {
            throw new \RuntimeException(
                'Resolve existing review and allocation statuses before rolling back.'
            );
        }

        DB::statement("
            ALTER TABLE material_requisition_items
            MODIFY COLUMN availability_status ENUM(
                'pending',
                'available',
                'partially_available',
                'unavailable',
                'manual_procurement'
            ) NOT NULL DEFAULT 'pending'
        ");
    }
};