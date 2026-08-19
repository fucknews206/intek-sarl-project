<?php

namespace App\Services;

use App\Models\Ticket;
use App\Models\User;
use App\Notifications\TicketWorkflowNotification;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class AccountabilityService
{
    /**
     * Inspecte tous les tickets ouverts et applique la logique d'accountability
     */
    public function inspectAllTickets(): array
    {
        $openTickets = Ticket::with(['client', 'devices', 'assignments.technician.user'])
            ->whereNotIn('current_status', ['FERMÉ'])
            ->get();

        return $this->inspectTickets($openTickets);
    }

    /**
     * Runs only the alerts a signed-in dashboard is responsible for. This keeps
     * technician reminders independent from the Chef dashboard and avoids
     * exposing another technician's tickets.
     */
    public function inspectForUser(User $user): array
    {
        $query = Ticket::with(['client', 'devices', 'assignments.technician.user'])
            ->whereNotIn('current_status', ['FERMÉ']);

        if ($user->hasRole('Chef de Service')) {
            $query->whereIn('current_status', ['NOUVEAU', 'Nouveau']);
        } elseif ($user->hasRole('Technicien')) {
            $query->where('current_status', 'EN COURS')
                ->whereHas('assignments', fn ($assignment) => $assignment->where('technician_id', $user->technician?->id));
        } else {
            return ['analyzed' => 0, 'reminders_sent' => 0, 'escalated_to_chef' => 0, 'escalated_to_admin' => 0, 'priority_increased' => 0, 'alerts' => []];
        }

        return $this->inspectTickets($query->get());
    }

    private function inspectTickets($openTickets): array
    {

        $actionSummary = [
            'analyzed' => $openTickets->count(),
            'reminders_sent' => 0,
            'escalated_to_chef' => 0,
            'escalated_to_admin' => 0,
            'priority_increased' => 0,
            'alerts' => []
        ];

        foreach ($openTickets as $ticket) {
            $analysis = $this->evaluateTicket($ticket);
            if ($analysis['level'] !== 'normal') {
                $actionSummary['alerts'][] = $analysis;
            }
            if ($analysis['action'] !== 'none') {
                $this->executeAction($ticket, $analysis, $actionSummary);
            }
        }

        return $actionSummary;
    }

    /**
     * Exécute l'inspection et retourne un résumé comptabilisé pour les tests
     */
    public function run(): array
    {
        $summary = $this->inspectAllTickets();
        return [
            'analyzed' => $summary['analyzed'],
            'reminded' => $summary['reminders_sent'] + $summary['escalated_to_chef'] + $summary['escalated_to_admin'],
            'escalated' => $summary['escalated_to_chef'] + $summary['escalated_to_admin'],
            'summary' => $summary,
        ];
    }

    /**
     * Évalue l'état de responsabilisation d'un ticket individuel
     */
    public function evaluateTicket(Ticket $ticket): array
    {
        $now = Carbon::now();
        $createdAt = $ticket->created_at;
        $slaDueAt = $ticket->sla_due_at ?: $createdAt->copy()->addHours(24);
        $minutesElapsed = $createdAt->diffInMinutes($now);
        $minutesUntilSla = $now->diffInMinutes($slaDueAt, false); // Négatif si dépassé

        $assignedTech = $ticket->assignments->first()?->technician?->user;
        $responsibleRole = 'ADS';
        $responsiblePerson = $ticket->ads?->name ?: 'ADS non assigné';

        if (in_array($ticket->current_status, ['NOUVEAU', 'Nouveau'], true)) {
            $responsibleRole = 'Chef de Service';
            $responsiblePerson = 'Chef de Service (Attente d\'affectation)';
        } elseif ($ticket->current_status === 'EN COURS') {
            $responsibleRole = 'Technicien';
            $responsiblePerson = $assignedTech?->name ?: 'Technicien non assigné';
        } elseif ($ticket->current_status === 'RÉSOLU') {
            $responsibleRole = 'ADS';
            $responsiblePerson = 'ADS (Attente notification client)';
        }

        $level = 'normal';
        $action = 'none';
        $voiceMessage = null;

        // Assignment and acceptance are business facts; viewing a notification never changes them.
        // A new ticket is sent to the Chef de Service as soon as it is created.
        // Start the first unassigned-ticket reminder after five minutes.
        if (in_array($ticket->current_status, ['NOUVEAU', 'Nouveau'], true) && $minutesElapsed >= 5) {
            $level = 'critical';
            if ($this->dueForReminder($ticket, 'chef')) $action = 'escalate_chef';
            $voiceMessage = "Attention. Le ticket numéro {$ticket->ticket_number} n'a pas encore été assigné. Veuillez procéder à son affectation.";
        }
        // Condition 2 : SLA dépassé de plus de 2 heures -> Escalade Admin
        elseif ($minutesUntilSla <= -120) {
            $level = 'critical';
            $action = 'escalate_admin';
            $voiceMessage = "Alerte maximale. Le ticket numéro {$ticket->ticket_number} accuse un retard de plus de deux heures.";
        }
        // Condition 3 : SLA expiré ou imminente (< 60 minutes) -> Rappel urgent + augmentation priorité
        elseif ($minutesUntilSla <= 60) {
            $level = 'warning';
            $action = 'urgent_reminder';
            $voiceMessage = "Attention. Le ticket numéro {$ticket->ticket_number} expire très bientôt.";
        }
        // Non démarré cinq minutes après l'affectation : premier rappel, puis
        // répétition toutes les cinq minutes via dueForReminder().
        elseif ($ticket->current_status === 'EN COURS' && ! $ticket->accepted_at && $ticket->assigned_at?->diffInMinutes($now) >= 5) {
            $level = 'info';
            if ($this->dueForReminder($ticket, 'technicien')) $action = 'reminder';
            $voiceMessage = "Attention. Le ticket numéro {$ticket->ticket_number} n'a toujours pas été traité.";
        }

        return [
            'ticket_id' => $ticket->id,
            'ticket_number' => $ticket->ticket_number,
            'current_status' => $ticket->current_status,
            'priority' => $ticket->priority,
            'responsible_role' => $responsibleRole,
            'responsible_person' => $responsiblePerson,
            'minutes_elapsed' => $minutesElapsed,
            'minutes_until_sla' => $minutesUntilSla,
            'level' => $level,
            'action' => $action,
            'voice_message' => $voiceMessage,
            'is_overdue' => $minutesUntilSla < 0,
        ];
    }

    private function executeAction(Ticket $ticket, array $analysis, array &$summary): void
    {
        if ($analysis['action'] === 'escalate_chef') {
            try {
                $chefs = User::role('Chef de Service')->get();
                $chefs->each->notify(new TicketWorkflowNotification(
                    $ticket,
                    'Supervision Accountability — Escalade Chef',
                    $analysis['voice_message'],
                    'chef_reminder'
                ));
            } catch (\Throwable $e) {}
            $summary['escalated_to_chef']++;
            $this->logReminder($ticket, 'chef', $analysis['voice_message']);
        } elseif ($analysis['action'] === 'escalate_admin') {
            try {
                $admins = User::role('Administrateur')->get();
                $admins->each->notify(new TicketWorkflowNotification(
                    $ticket,
                    'Supervision Accountability — Escalade Administrateur',
                    $analysis['voice_message']
                ));
            } catch (\Throwable $e) {}
            $summary['escalated_to_admin']++;

            if ($ticket->priority !== 'Haute') {
                $ticket->update(['priority' => 'Haute']);
                $summary['priority_increased']++;
            }
        } elseif ($analysis['action'] === 'urgent_reminder') {
            $assignedTech = $ticket->assignments->first()?->technician?->user;
            if ($assignedTech) {
                $assignedTech->notify(new TicketWorkflowNotification(
                    $ticket,
                    'Échéance SLA Imminente',
                    $analysis['voice_message']
                ));
                $summary['reminders_sent']++;
            }
        }
        elseif ($analysis['action'] === 'reminder') {
            $assignedTech = $ticket->assignments->first()?->technician?->user;
            if ($assignedTech) {
                $assignedTech->notify(new TicketWorkflowNotification($ticket, 'Rappel de prise en charge', $analysis['voice_message'], 'technician_reminder'));
                $this->logReminder($ticket, 'technicien', $analysis['voice_message']);
                $summary['reminders_sent']++;
            }
        }
    }

    private function dueForReminder(Ticket $ticket, string $recipient): bool
    {
        $last = $ticket->notificationLogs()->where('channel', 'reminder')->where('recipient', $recipient)->latest('sent_at')->first();
        // Repeat the same Chef reminder every five minutes until assignment.
        return ! $last || $last->sent_at->lte(now()->subMinutes(5));
    }

    private function logReminder(Ticket $ticket, string $recipient, string $message): void
    {
        $ticket->notificationLogs()->create(['channel' => 'reminder', 'recipient' => $recipient, 'message' => $message, 'sent_at' => now()]);
    }
}
