<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller; use App\Models\Ticket; use App\Models\TicketWorkflow; use App\Models\User; use App\Services\WorkflowService; use Illuminate\Http\Request;
class WorkflowController extends Controller {
 public function show(Ticket $ticket) { return response()->json(TicketWorkflow::with(['stage','owner','tasks','logs'])->where('ticket_id',$ticket->id)->firstOrFail()); }
 public function advance(Request $request, Ticket $ticket, WorkflowService $service) { $data=$request->validate(['action'=>'required|string|max:80','comment'=>'nullable|string|max:2000','next_owner_id'=>'nullable|exists:users,id']); $workflow=TicketWorkflow::where('ticket_id',$ticket->id)->firstOrFail(); $owner=isset($data['next_owner_id'])?User::find($data['next_owner_id']):null; return response()->json($service->advance($workflow,$request->user(),$data['action'],$data['comment']??null,$owner)); }
}
