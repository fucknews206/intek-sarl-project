<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Equipment extends Model
{
    protected $fillable = ['asset_code', 'qr_token', 'barcode', 'serial_number', 'brand', 'model', 'category', 'purchase_date', 'warranty_end_date', 'warranty_status', 'client_id', 'location', 'current_status', 'created_by'];
    protected $casts = ['purchase_date' => 'date', 'warranty_end_date' => 'date'];

    public function client(): BelongsTo { return $this->belongsTo(Client::class); }
    public function creator(): BelongsTo { return $this->belongsTo(User::class, 'created_by'); }
    public function history(): HasMany { return $this->hasMany(EquipmentHistory::class); }
}
