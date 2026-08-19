<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ticket extends Model
{
    protected $fillable = [
        'deposit_number',
        'ticket_number',
        'client_id',
        'ads_id',
        'current_status',
        'priority',
        'intervention_type',
        'has_warranty',
        'client_signature',
        'ads_signature',
        'signature_date',
        'deposit_date',
        'sla_due_at',
        'resolved_at',
        'sla_escalated_at',
        'assigned_at', 'accepted_at', 'client_notified_at', 'waiting_reason', 'waiting_at', 'waiting_by', 'pause_reason', 'paused_at', 'paused_by',
    ];

    protected $casts = [
        'has_warranty' => 'boolean',
        'signature_date' => 'datetime',
        'deposit_date' => 'datetime',
        'sla_due_at' => 'datetime',
        'resolved_at' => 'datetime',
        'sla_escalated_at' => 'datetime',
        'assigned_at' => 'datetime', 'accepted_at' => 'datetime', 'client_notified_at' => 'datetime', 'waiting_at' => 'datetime', 'paused_at' => 'datetime',
    ];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function ads(): BelongsTo
    {
        return $this->belongsTo(User::class, 'ads_id');
    }

    public function devices(): HasMany
    {
        return $this->hasMany(TicketDevice::class);
    }

    public function accessories(): HasMany
    {
        return $this->hasMany(TicketAccessory::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(Attachment::class);
    }

    public function statusHistory(): HasMany
    {
        return $this->hasMany(StatusHistory::class);
    }

    public function notificationLogs(): HasMany
    {
        return $this->hasMany(TicketNotificationLog::class);
    }

    public function statusRequests(): HasMany
    {
        return $this->hasMany(TicketStatusRequest::class);
    }
}
