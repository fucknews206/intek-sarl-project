<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TechnicianSkill extends Model
{
    protected $fillable = ['technician_id', 'category'];

    public function technician(): BelongsTo
    {
        return $this->belongsTo(Technician::class);
    }
}
