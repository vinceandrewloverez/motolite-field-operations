<?php

namespace App\Services;

use App\Models\Material;

class MaterialValidationService
{
    // ==========================================
    // BATCH MATERIAL VALIDATION
    // ==========================================

    public function validateItems(array $items, bool $fillMissing = false): array
    {
        $codes = collect($items)
            ->pluck('material_code')
            ->map(fn ($code) => $this->normalizeCode($code))
            ->filter(fn ($code) => $code !== '' && $code !== 'MANUAL PR'
            )
            ->unique()
            ->values();

        $materials = collect();

        foreach ($codes->chunk(500) as $chunk) {
            $matches = Material::query()
                ->whereIn('material_code', $chunk->all())
                ->get();

            foreach ($matches as $material) {
                $materials->put(
                    $this->normalizeCode(
                        $material->material_code
                    ),
                    $material
                );
            }
        }

        return array_map(function ($item) use ($materials, $fillMissing) {
            $code = $this->normalizeCode(
                $item['material_code'] ?? null
            );

            $material = $materials->get($code);
            if ($fillMissing && $material && $material->is_active && ! $material->requires_review) {
                foreach (['description', 'unit'] as $field) {
                    if (trim((string) ($item[$field] ?? '')) === '') {
                        $item[$field] = $material->{$field};
                    }
                }
            }

            return $this->validateItem($item, $material);
        }, $items);
    }

    // ==========================================
    // INDIVIDUAL MATERIAL VALIDATION
    // ==========================================

    public function validateItem(
        array $item,
        ?Material $material
    ): array {
        $code = $this->normalizeCode(
            $item['material_code'] ?? null
        );

        $description = trim(
            (string) ($item['description'] ?? '')
        );

        $unit = trim(
            (string) ($item['unit'] ?? '')
        );

        $warnings = [];

        $item['material_code'] = $code !== ''
            ? $code
            : null;

        $item['is_manual_pr'] = $code === 'MANUAL PR';

        $item['is_verified'] = false;
        $item['code_verified'] = false;
        $item['requires_review'] = false;

        $item['material_id'] = null;
        $item['master_description'] = null;
        $item['master_unit'] = null;

        $item['description_mismatch'] = false;
        $item['unit_mismatch'] = false;

        $item['material_category'] = match (true) {
            $code === 'MANUAL PR' => 'manual_pr',
            str_starts_with($code, 'E') => 'e_code',
            str_starts_with($code, 'G') => 'g_code',
            default => 'other',
        };

        // ======================================
        // BASIC MATERIAL FIELD VALIDATION
        // ======================================

        $quantity = $item['quantity'] ?? null;

        if ($description === '') {
            $warnings[] = 'Missing description.';
        }

        if ($unit === '') {
            $warnings[] = 'Missing unit.';
        }

        if (mb_strlen($unit) > 50) {
            $warnings[] = 'Unit is too long.';
        }

        if (mb_strlen($code) > 255) {
            $warnings[] = 'Material code is too long.';
        }

        if (
            ! is_numeric($quantity) ||
            ! is_finite((float) $quantity) ||
            (float) $quantity <= 0 ||
            (float) $quantity > 99999999999.9999 ||
            ! preg_match(
                '/^\d+(\.\d{1,4})?$/',
                trim((string) $quantity)
            ) ||
            (float) $quantity < 0.0001
        ) {
            $warnings[] = 'Invalid quantity.';
        }

        if (! empty($warnings)) {
            $item['validation_status'] = 'invalid_data';
            $item['requires_review'] = true;

            return $this->finish($item, $warnings);
        }

        // ======================================
        // MANUAL PROCUREMENT
        // ======================================

        if ($code === 'MANUAL PR') {
            $item['validation_status'] = 'manual_pr';

            $warnings[] =
                'Material requires manual procurement.';

            return $this->finish($item, $warnings);
        }

        // ======================================
        // MISSING MATERIAL CODE
        // ======================================

        if ($code === '') {
            $item['validation_status'] = 'missing_code';
            $item['requires_review'] = true;

            $warnings[] = 'Missing material code.';

            return $this->finish($item, $warnings);
        }

        // ======================================
        // MATERIAL NOT FOUND
        // ======================================

        if (! $material) {
            $item['requires_review'] = true;

            if (str_starts_with($code, 'G')) {
                $item['validation_status'] =
                    'pending_master';

                $warnings[] =
                    'G-CODE is not available in the '
                    .'imported Material Master. '
                    .'Official verification is pending.';
            } else {
                $item['validation_status'] =
                    'unknown_code';

                $warnings[] =
                    'Material code not found in the '
                    .'GEMI Material Master.';
            }

            return $this->finish($item, $warnings);
        }

        // ======================================
        // OFFICIAL MATERIAL MASTER INFORMATION
        // ======================================

        $item['material_id'] = $material->id;

        $item['master_description'] =
            $material->description;

        $item['master_unit'] =
            $material->unit;

        // ======================================
        // INACTIVE MATERIAL
        // ======================================

        if (! $material->is_active) {
            $item['validation_status'] = 'inactive';
            $item['requires_review'] = true;

            $warnings[] =
                'Material is inactive or marked DO NOT USE.';

            return $this->finish($item, $warnings);
        }

        // ======================================
        // MATERIAL MASTER REVIEW
        // ======================================

        if ($material->requires_review) {
            $item['validation_status'] = 'needs_review';
            $item['requires_review'] = true;

            $warnings[] =
                $material->review_reason
                ?: 'Material Master record requires review.';

            return $this->finish($item, $warnings);
        }

        // ======================================
        // OFFICIAL CODE VERIFIED
        // ======================================

        $item['code_verified'] = true;

        // ======================================
        // DESCRIPTION COMPARISON
        // ======================================

        if (
            $this->normalizeText($description) !==
            $this->normalizeText($material->description)
        ) {
            $item['description_mismatch'] = true;

            $warnings[] =
                'Material code is recognized, but the '
                .'description differs from the official '
                .'Material Master. Review specifications.';
        }

        // ======================================
        // UNIT COMPARISON
        // ======================================

        if (
            $this->normalizeUnit($unit) !==
            $this->normalizeUnit($material->unit)
        ) {
            $item['unit_mismatch'] = true;

            $warnings[] =
                'Unit differs from the official Material '
                .'Master. Review the unit and quantity '
                .'conversion before requisition.';
        }

        // ======================================
        // FINAL VALIDATION STATUS
        // ======================================

        if ($item['unit_mismatch']) {
            $item['validation_status'] = 'unit_mismatch';
            $item['requires_review'] = true;

        } elseif ($item['description_mismatch']) {
            $item['validation_status'] =
                'description_mismatch';

            $item['requires_review'] = true;

        } else {
            $item['validation_status'] = 'verified';
            $item['is_verified'] = true;
        }

        return $this->finish($item, $warnings);
    }

    // ==========================================
    // NORMALIZE MATERIAL CODE
    // ==========================================

    private function normalizeCode(?string $value): string
    {
        $value = mb_strtoupper(trim($value ?? ''));

        return preg_replace(
            '/\s+/u',
            ' ',
            $value
        ) ?? $value;
    }

    // ==========================================
    // NORMALIZE DESCRIPTION
    // ==========================================

    private function normalizeText(?string $value): string
    {
        $value = mb_strtoupper(trim($value ?? ''));

        return preg_replace(
            '/\s+/u',
            ' ',
            $value
        ) ?? $value;
    }

    // ==========================================
    // NORMALIZE UNIT OF MEASUREMENT
    // ==========================================

    private function normalizeUnit(?string $value): string
    {
        $unit = $this->normalizeText($value);

        return match ($unit) {
            'PC',
            'PCS',
            'PIECE',
            'PIECES' => 'PC',

            'SET',
            'SETS' => 'SET',

            'M',
            'METER',
            'METERS',
            'METRE',
            'METRES' => 'M',

            'KG',
            'KGS',
            'KILOGRAM',
            'KILOGRAMS' => 'KG',

            'L',
            'LTR',
            'LITER',
            'LITERS' => 'L',

            'LOT',
            'LOTS' => 'LOT',

            'ROLL',
            'ROLLS' => 'ROLL',

            'BOX',
            'BOXES' => 'BOX',

            default => $unit,
        };
    }

    // ==========================================
    // FINALIZE VALIDATION RESULT
    // ==========================================

    private function finish(
        array $item,
        array $warnings
    ): array {
        $item['warnings'] = array_values(
            array_unique($warnings)
        );

        return $item;
    }
}
