<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class WorkflowStage extends Model { protected $fillable=['workflow','code','name','position','owner_role','required_action','completion_rules','due_hours','is_terminal']; protected $casts=['completion_rules'=>'array','is_terminal'=>'boolean']; }
