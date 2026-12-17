<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ServiceReportActivity extends Model
{
    use HasFactory;

    protected $fillable = [
        'activity_name',
        'description',
        'quantity',
        'unit',
        'accomplishment',
        'remarks',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:4',
            'sort_order' => 'integer',
        ];
    }

    public function serviceReport(): BelongsTo
    {
        return $this->belongsTo(ServiceReport::class);
    }

    public function formattedQuantity(): ?string
    {
        if ($this->quantity === null) {
            return null;
        }

        // Retain decimal precision in the DB but do not display
        // whole quantities as unnecessary four-place decimals.
        $quantity = (string) $this->quantity;

        if (str_contains($quantity, '.')) {
            $quantity = rtrim(rtrim($quantity, '0'), '.');
        }

        return $quantity === '-0' ? '0' : $quantity;
    }
}
