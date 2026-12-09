<?php

namespace App\Console\Commands;

use App\Models\Material;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class ImportMaterials extends Command
{
    protected $signature = 'materials:import
                            {file : Path to the GEMI CSV file}
                            {--dry-run : Preview without saving}';

    protected $description =
        'Import GEMI material master records from CSV';

    public function handle(): int
    {
        $path = $this->argument('file');

        if (!is_file($path)) {
            $path = base_path($path);
        }

        if (!is_file($path) || !is_readable($path)) {
            $this->error('CSV file not found or unreadable.');

            return self::FAILURE;
        }

        $this->info('Reading GEMI material master...');

        try {
            $records = $this->readCsv($path);
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        if (empty($records)) {
            $this->error('No valid material records found.');

            return self::FAILURE;
        }

        // ==========================================
        // GROUP RECORDS BY MATERIAL CODE
        // ==========================================

        $grouped = [];

        foreach ($records as $record) {
            $grouped[$record['material_code']][] = $record;
        }

        $materials = [];
        $duplicateCount = 0;
        $inactiveCount = 0;
        $reviewCount = 0;

        $timestamp = now();

        foreach ($grouped as $code => $rows) {
            $duplicate = count($rows) > 1;

            if ($duplicate) {
                $duplicateCount++;
            }

            // Prefer a non-deleted description.
            $normalRows = array_values(array_filter(
                $rows,
                fn ($row) => !$this->isDiscontinued(
                    $row['description']
                )
            ));

            $selected = $normalRows[0] ?? $rows[0];

            $inactive = $this->isDiscontinued(
                $selected['description']
            );

            $reasons = [];

            if ($duplicate) {
                $reasons[] =
                    'Duplicate material code in GEMI source.';
            }

            if ($inactive) {
                $reasons[] =
                    'Material marked DO NOT USE or DELETED.';
            }

            if (blank($selected['description'])) {
                $reasons[] = 'Missing material description.';
            }

            if (blank($selected['unit'])) {
                $reasons[] = 'Missing unit of measurement.';
            }

            if (
                mb_strlen($selected['description'] ?? '') > 1000
            ) {
                $reasons[] =
                    'Unusually long material description.';
            }

            $requiresReview = !empty($reasons);

            if ($inactive) {
                $inactiveCount++;
            }

            if ($requiresReview) {
                $reviewCount++;
            }

            $materials[] = [
                'material_code' => (string) $code,

                'description' =>
                    $selected['description'],

                'material_type' =>
                    $selected['material_type'],

                'material_group' =>
                    $selected['material_group'],

                'material_group_description' =>
                    $selected['material_group_description'],

                'unit' =>
                    $selected['unit'],

                'is_active' => !$inactive,

                'requires_review' => $requiresReview,

                'review_reason' => $requiresReview
                    ? implode(' ', $reasons)
                    : null,

                'source' => 'GEMI',

                'imported_at' => $timestamp,

                'created_at' => $timestamp,

                'updated_at' => $timestamp,
            ];
        }

        // ==========================================
        // IMPORT SUMMARY
        // ==========================================

        $this->newLine();

        $this->table(
            ['Validation', 'Count'],
            [
                ['CSV material records', count($records)],
                ['Unique material codes', count($materials)],
                ['Duplicate material codes', $duplicateCount],
                ['Inactive materials', $inactiveCount],
                ['Requires review', $reviewCount],
                [
                    'Usable materials',
                    count($materials) - $reviewCount,
                ],
            ]
        );

        // ==========================================
        // DRY RUN
        // ==========================================

        if ($this->option('dry-run')) {
            $this->info(
                'Dry run completed. No database records were changed.'
            );

            return self::SUCCESS;
        }

        if (!$this->confirm(
            'Proceed with importing the material master?',
            false
        )) {
            $this->warn('Import cancelled.');

            return self::SUCCESS;
        }

        // ==========================================
        // SAVE TO DATABASE
        // ==========================================

        try {
            DB::transaction(function () use ($materials) {
                $chunks = array_chunk($materials, 500);

                $progress = $this->output
                    ->createProgressBar(count($materials));

                $progress->start();

                foreach ($chunks as $chunk) {
                    Material::upsert(
                        $chunk,
                        ['material_code'],
                        [
                            'description',
                            'material_type',
                            'material_group',
                            'material_group_description',
                            'unit',
                            'is_active',
                            'requires_review',
                            'review_reason',
                            'source',
                            'imported_at',
                            'updated_at',
                        ]
                    );

                    $progress->advance(count($chunk));
                }

                $progress->finish();
            });
        } catch (Throwable $exception) {
            $this->newLine();

            $this->error(
                'Import failed. Database changes were rolled back.'
            );

            $this->error($exception->getMessage());

            return self::FAILURE;
        }

        $this->newLine(2);

        $this->info('Material master imported successfully.');

        $this->table(
            ['Database records', 'Count'],
            [
                ['Total materials', Material::count()],
                ['Active materials', Material::active()->count()],
                ['Inactive materials', Material::inactive()->count()],
                [
                    'Requires review',
                    Material::requiresReview()->count(),
                ],
                [
                    'Usable materials',
                    Material::verified()->count(),
                ],
            ]
        );

        return self::SUCCESS;
    }

    // ==========================================
    // READ GEMI CSV
    // ==========================================

    private function readCsv(string $path): array
    {
        $handle = fopen($path, 'rb');

        if (!$handle) {
            throw new \RuntimeException(
                'Unable to open CSV file.'
            );
        }

        $headers = null;
        $records = [];

        $requiredHeaders = [
            'Material Code',
            'Material Description',
            'Type',
            'Material Group',
            'Material Group Description',
            'UoM',
        ];

        try {
            while (
                ($row = fgetcsv(
                    $handle,
                    0,
                    ',',
                    '"',
                    ''
                )) !== false
            ) {
                $row = array_map(
                    fn ($value) => $this->normalize($value),
                    $row
                );

                // Automatically locate the actual header.
                if ($headers === null) {
                    if (
                        empty(array_diff(
                            $requiredHeaders,
                            $row
                        ))
                    ) {
                        $headers = array_flip($row);
                    }

                    continue;
                }

                $get = function (string $column) use (
                    $headers,
                    $row
                ): ?string {
                    $index = $headers[$column] ?? null;

                    if ($index === null) {
                        return null;
                    }

                    $value = $row[$index] ?? '';

                    return $value !== ''
                        ? $value
                        : null;
                };

                $code = $get('Material Code');

                if ($code === null) {
                    continue;
                }

                // Prevent accidental repeated header imports.
                if ($code === 'Material Code') {
                    continue;
                }

                $code = mb_strtoupper($code);

                $records[] = [
                    'material_code' => $code,

                    'description' =>
                        $get('Material Description'),

                    'material_type' =>
                        $get('Type'),

                    'material_group' =>
                        $get('Material Group'),

                    'material_group_description' =>
                        $get('Material Group Description'),

                    'unit' =>
                        $get('UoM'),
                ];
            }
        } finally {
            fclose($handle);
        }

        if ($headers === null) {
            throw new \RuntimeException(
                'Required GEMI CSV headers were not found.'
            );
        }

        return $records;
    }

    // ==========================================
    // CHARACTER ENCODING
    // ==========================================

    private function normalize(?string $value): string
    {
        $value = $value ?? '';

        // Remove UTF-8 byte order mark.
        $value = preg_replace(
            '/^\xEF\xBB\xBF/',
            '',
            $value
        ) ?? $value;

        // GEMI exports may contain Windows-1252 characters.
        if (!mb_check_encoding($value, 'UTF-8')) {
            $value = mb_convert_encoding(
                $value,
                'UTF-8',
                'Windows-1252'
            );
        }

        return trim($value);
    }

    // ==========================================
    // DISCONTINUED MATERIAL DETECTION
    // ==========================================

    private function isDiscontinued(
        ?string $description
    ): bool {
        return preg_match(
            '/\bDO\s+NOT\s+USE\b|\bDELETED\b/iu',
            $description ?? ''
        ) === 1;
    }
}