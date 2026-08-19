<?php
namespace App\Events;
use App\Models\TicketWorkflow; use App\Models\WorkflowStage; use App\Models\User; use Illuminate\Foundation\Events\Dispatchable;
class WorkflowTransitioned { use Dispatchable; public function __construct(public TicketWorkflow $workflow, public ?WorkflowStage $from, public WorkflowStage $to, public ?User $previousOwner, public ?User $newOwner, public User $actor, public ?string $comment) {} }
