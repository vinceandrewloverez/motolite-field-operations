<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeploymentWorker extends Model
{
    use HasFactory;

    protected $table = 'deployment_workers';

    protected $fillable = [
        'deployment_id',
        'worker_id',
        'assigned_by',
        'assigned_at',
    ];

    protected function casts(): array
    {
        return [
            'assigned_at' => 'datetime',
        ];
    }

    public function deployment(): BelongsTo
    {
        return $this->belongsTo(
            Deployment::class
        );
    }

    public function worker(): BelongsTo
    {
        return $this->belongsTo(
            Worker::class
        );
    }

    public function assigner(): BelongsTo
    {
        return $this->belongsTo(
            User::class,
            'assigned_by'
        );
    }
}
