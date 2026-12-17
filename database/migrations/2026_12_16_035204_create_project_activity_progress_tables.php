<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // MySQL DDL can persist even when a migration fails. Resume safely
        // if either of these new tables was already created.
        if (! Schema::hasTable('project_planned_activities')) {
            Schema::create('project_planned_activities', function (Blueprint $table) {
                $table->id();
                $table->foreignId('project_id');
                $table->foreignId('created_by');
                $table->string('activity_name', 255);
                $table->date('planned_start_date');
                $table->date('planned_end_date');
                $table->decimal('weight', 7, 4);
                $table->unsignedInteger('sort_order')->default(0);
                $table->timestamps();
            });
        }

        $this->requireColumns('project_planned_activities', [
            'id', 'project_id', 'created_by', 'activity_name',
            'planned_start_date', 'planned_end_date', 'weight',
            'sort_order', 'created_at', 'updated_at',
        ]);

        $this->ensureForeign('project_planned_activities', 'project_id', 'projects', 'ppa_project_fk');
        $this->ensureForeign('project_planned_activities', 'created_by', 'users', 'ppa_creator_fk');
        $this->ensureIndex('project_planned_activities', 'ppa_project_order', ['project_id', 'sort_order']);

        if (! Schema::hasTable('service_report_progress_entries')) {
            Schema::create('service_report_progress_entries', function (Blueprint $table) {
                $table->id();
                $table->foreignId('service_report_id');
                $table->foreignId('project_planned_activity_id');
                $table->unsignedInteger('revision')->default(1);
                $table->decimal('planned_percent', 7, 4)->nullable();
                $table->decimal('actual_percent', 7, 4)->nullable();
                $table->foreignId('recorded_by');
                $table->timestamps();
            });
        }

        $this->requireColumns('service_report_progress_entries', [
            'id', 'service_report_id', 'project_planned_activity_id',
            'revision', 'planned_percent', 'actual_percent',
            'recorded_by', 'created_at', 'updated_at',
        ]);

        // Short explicit constraint names avoid MySQL's identifier limit.
        // Detect constraints by their actual column/target, so the ones
        // created during the first attempt do not get duplicated.
        $this->ensureForeign('service_report_progress_entries', 'service_report_id', 'service_reports', 'srpe_report_fk');
        $this->ensureForeign('service_report_progress_entries', 'project_planned_activity_id', 'project_planned_activities', 'srpe_activity_fk');
        $this->ensureForeign('service_report_progress_entries', 'recorded_by', 'users', 'srpe_recorder_fk');

        $this->ensureIndex(
            'service_report_progress_entries',
            'srpe_report_revision_activity_unique',
            ['service_report_id', 'revision', 'project_planned_activity_id'],
            true
        );

        $this->ensureIndex(
            'service_report_progress_entries',
            'srpe_activity_lookup',
            ['project_planned_activity_id']
        );
    }

    private function requireColumns(string $table, array $columns): void
    {
        if (! Schema::hasColumns($table, $columns)) {
            throw new \RuntimeException(
                'Unexpected existing schema in '.$table.'. Inspect it before continuing. No tables were dropped.'
            );
        }
    }

    private function ensureForeign(
        string $table,
        string $column,
        string $referencedTable,
        string $name
    ): void {
        $foreignKeys = DB::table('information_schema.KEY_COLUMN_USAGE')
            ->where('TABLE_SCHEMA', DB::connection()->getDatabaseName())
            ->where('TABLE_NAME', $table)
            ->where('COLUMN_NAME', $column)
            ->whereNotNull('REFERENCED_TABLE_NAME')
            ->get();

        if ($foreignKeys->isNotEmpty()) {
            // Existing constraint from the partial migration is valid.
            // An unexpected relationship must not be silently replaced.
            foreach ($foreignKeys as $foreign) {
                if ($foreign->REFERENCED_TABLE_SCHEMA !== DB::connection()->getDatabaseName()
                    || $foreign->REFERENCED_TABLE_NAME !== $referencedTable
                    || $foreign->REFERENCED_COLUMN_NAME !== 'id') {
                    throw new \RuntimeException('Unexpected foreign key on '.$table.'.'.$column);
                }

                $rule = DB::table('information_schema.REFERENTIAL_CONSTRAINTS')
                    ->where('CONSTRAINT_SCHEMA', DB::connection()->getDatabaseName())
                    ->where('TABLE_NAME', $table)
                    ->where('CONSTRAINT_NAME', $foreign->CONSTRAINT_NAME)
                    ->value('DELETE_RULE');

                if (! in_array($rule, ['RESTRICT', 'NO ACTION'], true)) {
                    throw new \RuntimeException('Unexpected deletion rule on '.$table.'.'.$column);
                }
            }

            return;
        }

        Schema::table($table, function (Blueprint $blueprint) use ($column, $referencedTable, $name) {
            $blueprint->foreign($column, $name)
                ->references('id')
                ->on($referencedTable)
                ->restrictOnDelete();
        });
    }

    private function ensureIndex(
        string $table,
        string $name,
        array $columns,
        bool $unique = false
    ): void {
        $index = DB::table('information_schema.STATISTICS')
            ->where('TABLE_SCHEMA', DB::connection()->getDatabaseName())
            ->where('TABLE_NAME', $table)
            ->where('INDEX_NAME', $name)
            ->orderBy('SEQ_IN_INDEX')
            ->get();

        if ($index->isNotEmpty()) {
            if ($index->pluck('COLUMN_NAME')->all() !== $columns
                || ((int) $index->first()->NON_UNIQUE === 0) !== $unique) {
                throw new \RuntimeException('Unexpected index definition: '.$name);
            }

            return;
        }

        Schema::table($table, function (Blueprint $blueprint) use ($columns, $name, $unique) {
            if ($unique) {
                $blueprint->unique($columns, $name);
            } else {
                $blueprint->index($columns, $name);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_report_progress_entries');
        Schema::dropIfExists('project_planned_activities');
    }
};
