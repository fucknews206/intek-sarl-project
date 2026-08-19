<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TicketNotificationLog extends Model
{
    protected $fillable = [
        'ticket_id',
        'sent_by',
        'channel',
        'status',
        'kind',
        'recipient',
        'subject',
        'recipient_user_id',
        'provider_message_id',
        'provider',
        'message',
        'error_message',
        'sent_at',
        'delivered_at',
        'seen_at',
        'seen_by',
    ];

    protected $casts = [
        'sent_at' => 'datetime',
        'delivered_at' => 'datetime',
        'seen_at' => 'datetime',
    ];

    public function ticket()
    {
        return $this->belongsTo(Ticket::class);
    }

    public function sender()
    {
        return $this->belongsTo(User::class, 'sent_by');
    }

    public function recipientUser()
    {
        return $this->belongsTo(User::class, 'recipient_user_id');
    }
}

