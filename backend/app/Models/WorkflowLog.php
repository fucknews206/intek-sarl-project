<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class WorkflowLog extends Model { protected $fillable=['ticket_workflow_id','from_stage_id','to_stage_id','previous_owner_id','new_owner_id','acted_by','comment','occurred_at']; protected $casts=['occurred_at'=>'datetime']; }
