<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TicketDevice extends Model
{
    protected $fillable = [
        'ticket_id',
        'category',
        'brand',
        'model',
        'product_type',
        'serial_number',
        'purchase_date',
        'bl_number',
        'visual_state',
        'defect_description',
    ];

    protected $casts = [
        'purchase_date' => 'date',
    ];

    public function ticket(): BelongsTo
    {
        return $this->belongsTo(Ticket::class);
    }
}
