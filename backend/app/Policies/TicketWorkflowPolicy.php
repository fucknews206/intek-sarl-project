<?php
namespace App\Policies;
use App\Models\TicketWorkflow; use App\Models\User;
class TicketWorkflowPolicy { public function view(User $user, TicketWorkflow $workflow): bool { return ! $user->hasRole('Technicien') || $workflow->current_owner_id === $user->id; } public function advance(User $user, TicketWorkflow $workflow): bool { return $workflow->current_owner_id === $user->id || $user->hasRole('Administrateur'); } }
