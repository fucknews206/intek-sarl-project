<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class WorkflowRule extends Model { protected $fillable=['from_stage_id','to_stage_id','action','required_permission','conditions']; protected $casts=['conditions'=>'array']; }
