<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class TicketWorkflow extends Model { protected $fillable=['ticket_id','current_stage_id','current_owner_id','previous_owner_id','due_at','completion_percentage']; protected $casts=['due_at'=>'datetime']; public function ticket(): BelongsTo{return $this->belongsTo(Ticket::class);} public function stage(): BelongsTo{return $this->belongsTo(WorkflowStage::class,'current_stage_id');} public function owner(): BelongsTo{return $this->belongsTo(User::class,'current_owner_id');} public function tasks(): HasMany{return $this->hasMany(WorkflowTask::class);} public function logs(): HasMany{return $this->hasMany(WorkflowLog::class);} }
