<?php

namespace App\Services;

use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\IOFactory;

class BomParserService
{
    public function __construct(
        private MaterialValidationService $materialValidator
    ) {}

    public function parse(string $filePath): array
    {
        $reader = IOFactory::createReaderForFile($filePath);

        $reader->setReadDataOnly(true);

        $spreadsheet = $reader->load($filePath);

        try {
            $sheet = $spreadsheet->getSheet(0);

            $rows = $sheet->toArray(
                null,
                true,
                false,
                true
            );

            $items = [];
            $headerRow = null;
            $columns = [];

            // ==========================================
            // DETECT BOM HEADERS
            // ==========================================

            foreach ($rows as $rowNumber => $row) {
                $detected = [];

                foreach ($row as $column => $value) {
                    $header = strtoupper(
                        trim((string) $value)
                    );

                    $header = preg_replace(
                        '/[^A-Z0-9]/',
                        '',
                        $header
                    );

                    $field = match ($header) {
                        'ECODE',
                        'MATERIALCODE' => 'material_code',

                        'DESCRIPTION',
                        'MATERIALDESCRIPTION' => 'description',

                        'QTY',
                        'QUANTITY' => 'quantity',

                        'UNIT',
                        'UOM' => 'unit',

                        default => null,
                    };

                    if ($field !== null) {
                        $detected[$field] = $column;
                    }
                }

                if (count($detected) === 4) {
                    $headerRow = $rowNumber;
                    $columns = $detected;

                    break;
                }
            }

            // ==========================================
            // VALIDATE FILE STRUCTURE
            // ==========================================

            if ($headerRow === null) {
                throw ValidationException::withMessages([
                    'file' => 'Invalid BOM format. Required columns: '
                        .'E-CODE, Description, QTY, and UNIT.',
                ]);
            }

            // ==========================================
            // EXTRACT MATERIAL ROWS
            // ==========================================

            foreach ($rows as $rowNumber => $row) {
                if ($rowNumber <= $headerRow) {
                    continue;
                }

                $materialCode = trim((string) (
                    $row[$columns['material_code']] ?? ''
                ));

                $description = trim((string) (
                    $row[$columns['description']] ?? ''
                ));

                $quantity = trim((string) (
                    $row[$columns['quantity']] ?? ''
                ));

                $unit = trim((string) (
                    $row[$columns['unit']] ?? ''
                ));

                // Skip completely empty rows.

                if (
                    $materialCode === '' &&
                    $description === '' &&
                    $quantity === '' &&
                    $unit === ''
                ) {
                    continue;
                }

                $warnings = [];

                $isManualPr =
                    strtoupper($materialCode) === 'MANUAL PR';

                // ======================================
                // MATERIAL CODE VALIDATION
                // ======================================

                if ($materialCode === '') {
                    $warnings[] = 'Missing E-CODE.';
                }

                if ($isManualPr) {
                    $warnings[] =
                        'Manual procurement required.';
                }

                if (mb_strlen($materialCode) > 255) {
                    $warnings[] =
                        'Material code is too long.';
                }

                // ======================================
                // DESCRIPTION VALIDATION
                // ======================================

                if ($description === '') {
                    $warnings[] =
                        'Missing description.';
                }

                // ======================================
                // QUANTITY VALIDATION
                // ======================================

                if (
                    ! is_numeric($quantity) ||
                    ! is_finite((float) $quantity) ||
                    (float) $quantity <= 0 ||
                    (float) $quantity > 99999999999.9999 ||
                    round((float) $quantity, 4) <= 0
                ) {
                    $warnings[] =
                        'Invalid quantity.';
                }

                // ======================================
                // UNIT VALIDATION
                // ======================================

                if ($unit === '') {
                    $warnings[] = 'Missing unit.';
                }

                if (mb_strlen($unit) > 50) {
                    $warnings[] =
                        'Unit is too long.';
                }

                // ======================================
                // PRESERVE EXTRACTED MATERIAL DATA
                // ======================================

                $items[] = [
                    'material_code' => $materialCode !== ''
                        ? $materialCode
                        : null,

                    'description' => $description,

                    'quantity' => $quantity,

                    'unit' => $unit,

                    'source_row' => $rowNumber,

                    'is_manual_pr' => $isManualPr,

                    'is_verified' => false,

                    'warnings' => $warnings,
                ];
            }

            // ==========================================
            // VALIDATE EXTRACTED RECORDS
            // ==========================================

            if (empty($items)) {
                throw ValidationException::withMessages([
                    'file' => 'No material items were found.',
                ]);
            }

            // ==========================================
            // GEMI MATERIAL MASTER VALIDATION
            // ==========================================

            $items = $this->materialValidator
                ->validateItems($items);

            // ==========================================
            // RETURN VALIDATED MATERIALS FOR REVIEW
            // ==========================================

            return $items;

        } finally {
            $spreadsheet->disconnectWorksheets();
        }
    }
}
