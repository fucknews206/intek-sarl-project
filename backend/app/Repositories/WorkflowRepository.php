<?php
namespace App\Repositories;
use App\Models\WorkflowRule; use App\Models\WorkflowStage;
class WorkflowRepository { public function stage(string $code): WorkflowStage { return WorkflowStage::where('workflow','sav')->where('code',$code)->firstOrFail(); } public function rule(int $stageId,string $action): WorkflowRule { return WorkflowRule::where('from_stage_id',$stageId)->where('action',$action)->firstOrFail(); } }
