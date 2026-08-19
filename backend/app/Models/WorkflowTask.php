<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class WorkflowTask extends Model { protected $fillable=['ticket_workflow_id','stage_id','assigned_to','title','status','due_at','completed_at','completed_by','completion_comment']; protected $casts=['due_at'=>'datetime','completed_at'=>'datetime']; }
