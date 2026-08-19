<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TicketStatusRequest extends Model
{
    protected $fillable = ['ticket_id', 'requested_by', 'requested_status', 'reason', 'state', 'reviewed_by', 'reviewed_at', 'review_comment'];
    protected $casts = ['reviewed_at' => 'datetime'];
    public function ticket() { return $this->belongsTo(Ticket::class); }
    public function requester() { return $this->belongsTo(User::class, 'requested_by'); }
    public function reviewer() { return $this->belongsTo(User::class, 'reviewed_by'); }
}
