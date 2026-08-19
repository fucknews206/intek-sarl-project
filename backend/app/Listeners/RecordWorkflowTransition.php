<?php
namespace App\Listeners;
use App\Events\WorkflowTransitioned; use App\Models\WorkflowLog;
class RecordWorkflowTransition { public function handle(WorkflowTransitioned $event): void { WorkflowLog::create(['ticket_workflow_id'=>$event->workflow->id,'from_stage_id'=>$event->from?->id,'to_stage_id'=>$event->to->id,'previous_owner_id'=>$event->previousOwner?->id,'new_owner_id'=>$event->newOwner?->id,'acted_by'=>$event->actor->id,'comment'=>$event->comment,'occurred_at'=>now()]); } }
