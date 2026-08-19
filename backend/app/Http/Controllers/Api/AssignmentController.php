<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Assignment;
use App\Models\Ticket;
use App\Models\Technician;
use App\Models\StatusHistory;
use App\Models\ActivityLog;
use App\Notifications\TicketWorkflowNotification;
use App\Models\TicketWorkflow;
use App\Models\TicketNotificationLog;
use App\Services\WorkflowService;
use App\Services\SlaService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Notifications\DatabaseNotification;

class AssignmentController extends Controller
{
    public function store(Request $request, Ticket $ticket, WorkflowService $workflowService)
    {
        $request->validate([
            'technician_id' => 'required|exists:technicians,id',
        ]);

        if ($ticket->current_status !== 'NOUVEAU') {
            return response()->json([
                'message' => 'Seuls les nouveaux tickets peuvent être affectés.',
            ], 422);
        }

        $technician = Technician::with('assignments.ticket')->findOrFail($request->technician_id);
        $activeAssignments = $technician->assignments->filter(fn (Assignment $assignment) => $assignment->ticket && $assignment->ticket->current_status !== 'FERMÉ')->count();
        if ($activeAssignments >= $technician->max_active_tickets) {
            return response()->json(['message' => "La capacité de {$technician->user->name} est atteinte ({$activeAssignments}/{$technician->max_active_tickets})."], 422);
        }

        $oldStatus = $ticket->current_status;

        $assignment = Assignment::create([
            'ticket_id' => $ticket->id,
            'technician_id' => $request->technician_id,
            'assigned_by' => $request->user()->id,
        ]);

        $ticket->update(['current_status' => 'EN COURS', 'assigned_at' => now(), 'accepted_at' => null]);

        // This ticket has been assigned: an old Chef "new ticket" notification
        // must never be replayed as if it were still waiting for assignment.
        DatabaseNotification::query()->whereNull('read_at')->get()
            ->filter(function (DatabaseNotification $notification) use ($ticket) {
                $data = $notification->data;
                $text = "{$data['title']} {$data['message']}";
                return (int) ($data['ticket_id'] ?? 0) === $ticket->id
                    && (($data['kind'] ?? null) === 'chef_assignment'
                        || preg_match('/nouveau ticket à affecter|besoin d.\'affectation|n.a pas encore été assigné|escalade chef/i', $text));
            })
            ->each->markAsRead();

        $techUser = $technician->loadMissing('user')->user;

        $workflow = TicketWorkflow::where('ticket_id', $ticket->id)->first();
        if ($workflow) {
            $workflowService->advance($workflow, $request->user(), 'assign', "Technicien {$techUser->name} affecté.", $techUser);
        }
        $techUser->notify(new TicketWorkflowNotification(
            $ticket,
            'Nouveau ticket affecté',
            "Le ticket {$ticket->ticket_number} vous a été affecté.",
            'technician_assignment'
        ));
        // ADS also receives the status event so its dashboard counters update in
        // the other browser as soon as the Chef assigns the ticket.
        $ticket->ads?->notify(new TicketWorkflowNotification(
            $ticket,
            'Ticket affecté au technicien',
            "Le ticket {$ticket->ticket_number} a été affecté à {$techUser->name}.",
            'ticket_assigned'
        ));
        TicketNotificationLog::create(['ticket_id' => $ticket->id, 'sent_by' => $request->user()->id, 'channel' => 'notification', 'kind' => 'technician_ticket', 'status' => 'sent', 'recipient' => $techUser->email, 'recipient_user_id' => $techUser->id, 'message' => "Le ticket {$ticket->ticket_number} vous a été affecté.", 'sent_at' => now()]);

        StatusHistory::create([
            'ticket_id' => $ticket->id,
            'status_before' => $oldStatus,
            'status_after' => 'EN COURS',
            'set_by' => $request->user()->id,
            'comment' => "Ticket affecté au technicien {$techUser->name}.",
        ]);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'Affectation',
            'description' => "Ticket n° {$ticket->ticket_number} affecté à {$techUser->name}.",
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return response()->json($assignment->load('technician.user'), 201);
    }

    public function technicians()
    {
        return response()->json(
            Technician::with(['user', 'skills'])->where('is_active', true)->get()
        );
    }

    public function recommendations(Ticket $ticket, SlaService $sla)
    {
        return response()->json([
            'ticket_id' => $ticket->id,
            'recommendations' => collect($sla->recommend($ticket))->map(function (array $item) {
                return [
                    'technician' => $item['technician']->loadMissing('user', 'skills'),
                    'score' => $item['score'],
                    'open_tickets' => $item['open_tickets'],
                    'success_rate' => $item['success_rate'],
                    'late_tickets' => $item['late_tickets'],
                    'average_repair_minutes' => $item['average_repair_minutes'],
                    'specialty_match' => $item['specialty_match'],
                    'reasons' => $item['reasons'],
                ];
            })->values(),
        ]);
    }

    public function metrics()
    {
        $technicians = Technician::with(['user', 'skills', 'assignments.ticket'])->get()->map(function (Technician $technician) {
            $assignments = $technician->assignments;
            $completed = $assignments->filter(fn ($item) => $item->ticket && $item->ticket->resolved_at);
            $onTime = $completed->filter(fn ($item) => $item->ticket->resolved_at->lessThanOrEqualTo($item->ticket->sla_due_at));
            $durations = $completed->filter(fn ($item) => $item->ticket && $item->ticket->deposit_date && $item->ticket->resolved_at)->map(fn ($item) => $item->ticket->deposit_date->diffInMinutes($item->ticket->resolved_at));
            
            $openCount = $assignments->filter(fn ($item) => $item->ticket && $item->ticket->current_status !== 'FERMÉ')->count();
            $lateCount = $assignments->filter(fn ($item) => $item->ticket && $item->ticket->sla_due_at?->isPast() && $item->ticket->current_status !== 'FERMÉ')->count();
            $slaRate = $completed->isEmpty() ? 100 : round($onTime->count() * 100 / $completed->count(), 1);
            $avgMinutes = $durations->isEmpty() ? null : round($durations->avg());
            $successRate = $assignments->count() ? round(($completed->count() / $assignments->count()) * 100) : 100;

            // Capacite estimée : 5 tickets simultanés max
            $workloadPct = min(100, round(($openCount / max(1, $technician->max_active_tickets)) * 100));

            $statusLabel = !$technician->is_active ? 'Inactif' : ($openCount === 0 ? 'Disponible' : ($openCount >= 5 ? 'Surchargé' : 'Actif'));

            $avgFormatted = 'N/A';
            if ($avgMinutes !== null) {
                $h = intdiv($avgMinutes, 60);
                $m = $avgMinutes % 60;
                $avgFormatted = $h > 0 ? "{$h}h {$m}m" : "{$m}m";
            }

            return [
                'id' => $technician->id,
                'name' => $technician->user->name,
                'email' => $technician->user->email,
                'is_active' => $technician->is_active,
                'competence_level' => $technician->competence_level,
                'max_active_tickets' => $technician->max_active_tickets,
                'skills' => $technician->skills->pluck('category')->values(),
                'open_tickets' => $openCount,
                'completed_tickets' => $completed->count(),
                'late_tickets' => $lateCount,
                'sla_rate' => $slaRate,
                'success_rate' => $successRate,
                'workload_percentage' => $workloadPct,
                'status_label' => $statusLabel,
                'average_repair_minutes' => $avgMinutes,
                'average_repair_formatted' => $avgFormatted,
            ];
        })->sortByDesc(fn ($metric) => $metric['sla_rate'] * 2 - $metric['open_tickets'] * 5 - $metric['late_tickets'] * 10)
          ->values();

        $ranked = $technicians->map(function ($item, $index) {
            $item['rank'] = $index + 1;
            return $item;
        });

        return response()->json($ranked);
    }

    public function create(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255', 'email' => 'required|email|unique:users,email',
            'password' => 'required|string|min:8', 'skills' => 'required|array|min:1',
            'skills.*' => 'in:Imprimante,Régulateur de tension,Serveur,Unité centrale,Photocopieur,Scanner,Onduleur,Caméra de surveillance,Climatiseur,Groupe électrogène',
            'competence_level' => 'required|in:Junior,Intermédiaire,Senior',
        ]);
        $technician = DB::transaction(function () use ($data) {
            $user = \App\Models\User::create(['name' => $data['name'], 'email' => $data['email'], 'password' => Hash::make($data['password'])]);
            $user->assignRole('Technicien');
            $technician = Technician::create(['user_id' => $user->id, 'competence_level' => $data['competence_level']]);
            foreach ($data['skills'] ?? [] as $category) $technician->skills()->create(['category' => $category]);
            return $technician;
        });
        return response()->json($technician->load('user', 'skills'), 201);
    }

    public function update(Request $request, Technician $technician)
    {
        $data = $request->validate(['name' => 'required|string|max:255', 'email' => 'required|email|unique:users,email,'.$technician->user_id, 'password' => 'nullable|string|min:8', 'skills' => 'required|array|min:1', 'skills.*' => 'in:Imprimante,Régulateur de tension,Serveur,Unité centrale,Photocopieur,Scanner,Onduleur,Caméra de surveillance,Climatiseur,Groupe électrogène', 'competence_level' => 'required|in:Junior,Intermédiaire,Senior']);
        DB::transaction(function () use ($technician, $data) {
            $userData = ['name' => $data['name'], 'email' => $data['email']];
            if (! empty($data['password'])) $userData['password'] = Hash::make($data['password']);
            $technician->user->update($userData);
            $technician->update(['competence_level' => $data['competence_level']]);
            $technician->skills()->delete();
            foreach ($data['skills'] ?? [] as $category) $technician->skills()->create(['category' => $category]);
        });
        return response()->json($technician->fresh()->load('user', 'skills'));
    }

    public function setActive(Request $request, Technician $technician)
    {
        $data = $request->validate(['is_active' => 'required|boolean']);
        $technician->update($data);
        return response()->json($technician->load('user', 'skills'));
    }
}
