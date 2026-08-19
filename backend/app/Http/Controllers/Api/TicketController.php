<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Ticket;
use App\Models\Client;
use App\Models\Company;
use App\Models\TicketDevice;
use App\Models\TicketAccessory;
use App\Models\StatusHistory;
use App\Models\ActivityLog;
use App\Models\User;
use App\Notifications\TicketWorkflowNotification;
use App\Services\WorkflowService;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Services\SlaService;
use App\Models\TicketNotificationLog;
use App\Models\TicketStatusRequest;
use App\Services\ClientEmailService;
use App\Services\ClientSmsService;
use Illuminate\Notifications\DatabaseNotification;

class TicketController extends Controller
{
    public function index(Request $request)
    {
        $query = Ticket::with(['client.company', 'devices', 'accessories', 'assignments.technician.user', 'statusHistory']);

        // Role-based filtering: technicians only see their assigned tickets
        $user = $request->user();
        if ($user->hasRole('Technicien')) {
            $technicianId = $user->technician?->id;
            $query->whereHas('assignments', function ($q) use ($technicianId) {
                $q->where('technician_id', $technicianId);
            });
        }

        // Search filters
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('ticket_number', 'like', "%{$s}%")
                  ->orWhere('deposit_number', 'like', "%{$s}%")
                  ->orWhereHas('client', function ($cq) use ($s) {
                      $cq->where('name', 'like', "%{$s}%")
                         ->orWhere('phone_primary', 'like', "%{$s}%")
                         ->orWhere('phone_secondary', 'like', "%{$s}%");
                  })
                  ->orWhereHas('client.company', function ($coq) use ($s) {
                      $coq->where('name', 'like', "%{$s}%");
                  })
                  ->orWhereHas('devices', function ($dq) use ($s) {
                      $dq->where('serial_number', 'like', "%{$s}%")
                         ->orWhere('brand', 'like', "%{$s}%")
                         ->orWhere('model', 'like', "%{$s}%");
                  });
            });
        }

        if ($request->filled('status')) {
            $query->where('current_status', $request->status);
        }
        if ($request->filled('priority')) {
            $query->where('priority', $request->priority);
        }
        if ($request->filled('city')) {
            $query->whereHas('client', function ($q) use ($request) {
                $q->where('city', $request->city);
            });
        }

        $tickets = $query->orderBy('created_at', 'desc')->paginate(20);
        $sla = app(SlaService::class);
        $tickets->getCollection()->each(fn (Ticket $ticket) => $ticket->setAttribute('sla', $sla->payload($ticket)));

        return response()->json($tickets);
    }

    public function store(Request $request, WorkflowService $workflowService)
    {
        $request->validate([
            'client.name' => 'required|string|max:255',
            'client.phone_primary' => 'required|string|max:50',
            'client.phone_secondary' => 'nullable|string|max:50',
            'client.email' => 'nullable|email|max:255',
            'client.type' => 'required|in:particulier,entreprise',
            'client.company_name' => 'nullable|string|max:255',
            'client.address' => 'nullable|string|max:500',
            'client.city' => 'required|in:Yaoundé,Douala',
            'intervention_type' => 'required|in:Interne,Externe',
            'has_warranty' => 'required|boolean',
            'priority' => 'required|in:Faible,Normale,Haute',
            'devices' => 'required|array|min:1',
            'devices.*.category' => 'required|string|max:255',
            'devices.*.brand' => 'nullable|string|max:255',
            'devices.*.model' => 'nullable|string|max:255',
            'devices.*.product_type' => 'nullable|string|max:255',
            'devices.*.serial_number' => 'nullable|string|max:255',
            'devices.*.purchase_date' => 'nullable|date',
            'devices.*.bl_number' => 'nullable|string|max:255',
            'devices.*.visual_state' => 'nullable|string',
            'devices.*.defect_description' => 'required|string',
            'accessories' => 'nullable|array',
            'accessories.*' => 'string|max:255',
            'client_signature' => 'nullable|string',
            'ads_signature' => 'nullable|string',
        ]);

        return DB::transaction(function () use ($request, $workflowService) {
            // Create or find company
            $companyId = null;
            if ($request->input('client.type') === 'entreprise' && $request->filled('client.company_name')) {
                $company = Company::firstOrCreate(
                    ['name' => $request->input('client.company_name')],
                    ['address' => $request->input('client.address')]
                );
                $companyId = $company->id;
            }

            // Create client
            $client = Client::create([
                'name' => $request->input('client.name'),
                'phone_primary' => $request->input('client.phone_primary'),
                'phone_secondary' => $request->input('client.phone_secondary'),
                'email' => $request->input('client.email'),
                'type' => $request->input('client.type'),
                'company_id' => $companyId,
                'address' => $request->input('client.address'),
                'city' => $request->input('client.city'),
            ]);

            // Generate ticket numbers
            $nextId = (Ticket::max('id') ?? 0) + 1;
            $depNo = 'DEP-' . date('Ym') . '-' . str_pad($nextId, 4, '0', STR_PAD_LEFT);
            $tktNo = 'TKT-' . date('Ym') . '-' . str_pad($nextId, 4, '0', STR_PAD_LEFT);

            // Create ticket
            $ticket = Ticket::create([
                'deposit_number' => $depNo,
                'ticket_number' => $tktNo,
                'client_id' => $client->id,
                'ads_id' => $request->user()->id,
                'current_status' => 'NOUVEAU',
                'priority' => $request->priority,
                'intervention_type' => $request->intervention_type,
                'has_warranty' => $request->has_warranty,
                'client_signature' => $request->client_signature,
                'ads_signature' => $request->ads_signature,
                'signature_date' => Carbon::now(),
                'deposit_date' => Carbon::now(),
                'sla_due_at' => Carbon::now()->addHours(SlaService::HOURS),
            ]);

            // Create devices
            foreach ($request->devices as $deviceIndex => $device) {
                // ADS may enter the manufacturer's serial number.  When it is not
                // available at deposit time, assign a readable internal serial so
                // every device remains traceable and searchable.
                $serialNumber = trim((string) ($device['serial_number'] ?? ''));
                if ($serialNumber === '') {
                    $serialNumber = sprintf('GRID-%s-%04d-%02d', now()->format('ymd'), $ticket->id, $deviceIndex + 1);
                }

                TicketDevice::create([
                    'ticket_id' => $ticket->id,
                    'category' => $device['category'],
                    'brand' => $device['brand'] ?? null,
                    'model' => $device['model'] ?? null,
                    'product_type' => $device['product_type'] ?? null,
                    'serial_number' => $serialNumber,
                    'purchase_date' => $device['purchase_date'] ?? null,
                    'bl_number' => $device['bl_number'] ?? null,
                    'visual_state' => $device['visual_state'] ?? null,
                    'defect_description' => $device['defect_description'],
                ]);
            }

            // Create accessories
            if ($request->has('accessories')) {
                foreach ($request->accessories as $accName) {
                    TicketAccessory::create([
                        'ticket_id' => $ticket->id,
                        'accessory_name' => $accName,
                    ]);
                }
            }

            // Status history
            StatusHistory::create([
                'ticket_id' => $ticket->id,
                'status_before' => null,
                'status_after' => 'NOUVEAU',
                'set_by' => $request->user()->id,
                'comment' => "Création du ticket lors du dépôt de l'appareil.",
            ]);

            ActivityLog::create([
                'user_id' => $request->user()->id,
                'action' => 'Création de Ticket',
                'description' => "Ticket n° {$tktNo} créé pour le client {$client->name}.",
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);

            $workflowService->start($ticket, $request->user());

            $serviceManagers = User::role('Chef de Service')->get();

            DB::afterCommit(function () use ($serviceManagers, $ticket) {
                $serviceManagers->each(function (User $manager) use ($ticket) {
                    $message = "Nouveau ticket créé. Besoin d'affectation immédiate. Ticket numéro {$ticket->ticket_number}.";
                    $manager->notify(new TicketWorkflowNotification($ticket, 'Nouveau ticket à affecter', $message, 'chef_assignment'));
                    TicketNotificationLog::create(['ticket_id' => $ticket->id, 'sent_by' => $ticket->ads_id, 'channel' => 'notification', 'kind' => 'chef_ticket', 'status' => 'sent', 'recipient' => $manager->email, 'recipient_user_id' => $manager->id, 'message' => $message, 'sent_at' => now()]);
                });
            });

            return response()->json(
                $ticket->load(['client.company', 'devices', 'accessories', 'statusHistory']),
                201
            );
        });
    }

    public function show(Ticket $ticket, SlaService $sla)
    {
        $user = request()->user();
        if ($user->hasRole('Technicien') && ! $ticket->assignments()
            ->where('technician_id', $user->technician?->id)
            ->exists()) {
            abort(403, 'Ce ticket ne vous est pas affecté.');
        }

        $seen = TicketNotificationLog::where('ticket_id', $ticket->id)->where('recipient_user_id', $user->id)->whereNull('seen_at')->update(['seen_at' => now(), 'seen_by' => $user->id]);
        if ($seen) StatusHistory::create(['ticket_id' => $ticket->id, 'status_before' => $ticket->current_status, 'status_after' => $ticket->current_status, 'set_by' => $user->id, 'comment' => 'Notification consultée.']);
        $ticket->load([
            'client.company',
            'devices',
            'accessories',
            'assignments.technician.user',
            'assignments.technician.skills',
            'attachments',
            'statusHistory.setBy',
            'ads',
            'notificationLogs.sender',
            'statusRequests.requester', 'statusRequests.reviewer',
        ]);
        $comments = $ticket->comments()->with(['user', 'revisions'])->latest('updated_at')->get();
        // API/RBAC boundary: an ADS cannot obtain technician-only comments.
        if ($user->hasRole('ADS')) $comments = $comments->filter(fn ($comment) => ! $comment->is_internal);
        // A technician sees only their own technical comment and Chef de Service
        // notes. Other technicians' comments never leave the API.
        if ($user->hasRole('Technicien')) {
            $comments = $comments->filter(fn ($comment) => $comment->user_id === $user->id || $comment->user?->hasRole('Chef de Service'));
        }
        // The main ticket view shows the technician's current comment, not a
        // historical stack of revisions. Previous text remains in revisions.
        $seenTechnicians = [];
        $comments = $comments->filter(function ($comment) use (&$seenTechnicians) {
            if (! $comment->user?->hasRole('Technicien')) return true;
            if (in_array($comment->user_id, $seenTechnicians, true)) return false;
            $seenTechnicians[] = $comment->user_id;
            return true;
        });
        $ticket->setRelation('comments', $comments->values());
        $ticket->setAttribute('sla', $sla->payload($ticket));
        $ticket->setAttribute('unseen_tasks', $ticket->notificationLogs->whereNull('seen_at')->whereIn('kind', ['chef_ticket', 'technician_ticket'])->values());
        $history = TicketDevice::with(['ticket.comments.user', 'ticket.assignments.technician.user'])
            ->whereIn('serial_number', $ticket->devices->pluck('serial_number')->filter())->where('ticket_id', '!=', $ticket->id)->get();
        $ticket->setAttribute('device_history', $history);
        $ticket->setAttribute('repair_insights', $user->hasRole('ADS') ? [] : $ticket->devices->flatMap(function (TicketDevice $device) use ($history, $user) {
            return $history->filter(fn (TicketDevice $past) => $past->serial_number === $device->serial_number || $past->category === $device->category)
                ->map(function (TicketDevice $past) use ($device, $user) {
                    $sameSerial = $past->serial_number && $past->serial_number === $device->serial_number;
                    $pastComments = $past->ticket->comments;
                    if ($user->hasRole('Technicien')) {
                        $pastComments = $pastComments->filter(fn ($comment) => $comment->user_id === $user->id || $comment->user?->hasRole('Chef de Service'));
                    }
                    $solution = $pastComments->whereIn('type', ['technical_report', 'diagnostic'])->last()?->content;
                    return [
                        'device' => trim("{$past->brand} {$past->model}"),
                        'ticket_number' => $past->ticket->ticket_number,
                        'date' => $past->ticket->resolved_at?->toDateString() ?: $past->ticket->created_at->toDateString(),
                        'probability' => $sameSerial ? 93 : 65,
                        'solution' => $solution,
                        'technician' => $past->ticket->assignments->first()?->technician?->user?->name,
                        'duration_minutes' => $past->ticket->resolved_at && $past->ticket->deposit_date ? $past->ticket->deposit_date->diffInMinutes($past->ticket->resolved_at) : null,
                    ];
                });
        })->values());
        return response()->json($ticket);
    }

    public function updateStatus(Request $request, Ticket $ticket)
    {
        $request->validate([
            'status' => 'required|string|in:NOUVEAU,EN COURS,EN ATTENTE,EN PAUSE,RÉSOLU,FERMÉ',
            'comment' => 'nullable|string',
        ]);

        $oldStatus = $ticket->current_status;
        $newStatus = $request->status;

        if (! $this->canTransition($request->user(), $ticket, $newStatus)) {
            abort(403, 'Cette transition de statut n’est pas autorisée.');
        }

        $ticket->update($this->statusAttributes($ticket, $newStatus, $request->user()->id, $request->comment));

        StatusHistory::create([
            'ticket_id' => $ticket->id,
            'status_before' => $oldStatus,
            'status_after' => $newStatus,
            'set_by' => $request->user()->id,
            'comment' => $request->comment,
        ]);

        ActivityLog::create([
            'user_id' => $request->user()->id,
            'action' => 'Changement de Statut Workflow',
            'description' => "Ticket n° {$ticket->ticket_number} : {$oldStatus} → {$newStatus}.",
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        $this->notifyStatusChange($ticket, $newStatus, $request->user()->id);

        return response()->json($ticket->load('statusHistory'));
    }

    private function canTransition($user, Ticket $ticket, string $newStatus): bool
    {
        $from = $ticket->current_status;
        if ($user->hasRole('ADS')) {
            return $from === 'RÉSOLU' && $newStatus === 'FERMÉ' && $user->can('close_tickets');
        }
        if ($user->hasRole('Administrateur')) return false;
        if ($user->hasRole('Chef de Service')) {
            // Supervision is intentionally limited to active workflow states. A Chef
            // cannot reopen a closed ticket through this endpoint.
            return ! in_array($from, ['NOUVEAU', 'FERMÉ'], true)
                && in_array($newStatus, ['EN COURS', 'EN ATTENTE', 'EN PAUSE', 'RÉSOLU'], true);
        }
        // A technician proposes a status through the status-request endpoint;
        // the official ticket status is always decided by the Chef de Service.
        return false;
    }

    private function statusAttributes(Ticket $ticket, string $status, int $actorId, ?string $reason = null): array
    {
        $attributes = ['current_status' => $status];
        if ($status === 'RÉSOLU' && ! $ticket->resolved_at) $attributes['resolved_at'] = now();
        if ($status === 'EN ATTENTE') {
            $attributes += ['waiting_reason' => $reason ?: 'Décision du Chef de Service.', 'waiting_at' => now(), 'waiting_by' => $actorId];
        }
        if ($status === 'EN PAUSE') {
            $attributes += ['pause_reason' => $reason ?: 'Décision du Chef de Service.', 'paused_at' => now(), 'paused_by' => $actorId];
        }
        if ($status === 'EN COURS') {
            $attributes += ['waiting_reason' => null, 'waiting_at' => null, 'waiting_by' => null, 'pause_reason' => null, 'paused_at' => null, 'paused_by' => null];
        }
        return $attributes;
    }

    private function notifyStatusChange(Ticket $ticket, string $status, int $actorId): void
    {
        $message = "Le ticket {$ticket->ticket_number} est maintenant « {$status} ».";
        $title = 'Mise à jour du ticket';
        $kind = 'workflow';
        $recipients = $ticket->assignments()->with('technician.user')->get()->pluck('technician.user')->filter();

        if ($status === 'RÉSOLU') {
            $title = 'Ticket résolu — restitution à organiser';
            $kind = 'ticket_resolved';
            $recipients = User::role(['ADS', 'Chef de Service'])->get();
        } elseif ($status === 'EN ATTENTE') {
            $recipients = User::role('ADS')->get()->merge($recipients);
        } elseif ($status === 'FERMÉ') {
            // A closed ticket is no longer an assignment task.  Remove any stale
            // "new ticket to assign" alert, then send the Chef the real event.
            $this->markTicketNotificationsRead($ticket, ['chef_assignment', 'chef_reminder']);
            $title = 'Ticket fermé par ADS';
            $kind = 'ticket_closed';
            $message = "Le ticket numéro {$ticket->ticket_number} a été fermé par l’ADS.";
            $recipients = User::role('Chef de Service')->get();
        }

        $recipients->where('id', '!=', $actorId)->each->notify(
            new TicketWorkflowNotification($ticket, $title, $message, $kind)
        );
    }

    private function markTicketNotificationsRead(Ticket $ticket, array $kinds): void
    {
        DatabaseNotification::query()->whereNull('read_at')->get()
            ->filter(function (DatabaseNotification $notification) use ($ticket, $kinds) {
                $data = $notification->data;
                $text = "{$data['title']} {$data['message']}";
                $legacyChefTask = in_array('chef_assignment', $kinds, true)
                    && preg_match('/nouveau ticket à affecter|besoin d.\'affectation|n.a pas encore été assigné|escalade chef/i', $text);

                return (int) ($data['ticket_id'] ?? 0) === $ticket->id
                    && (in_array($data['kind'] ?? null, $kinds, true) || $legacyChefTask);
            })
            ->each->markAsRead();
    }

    public function requestHold(Request $request, Ticket $ticket)
    {
        $data = $request->validate(['status' => 'required|in:EN ATTENTE,EN PAUSE,RÉSOLU', 'reason' => 'required|string|min:5|max:2000']);
        $user = $request->user();
        abort_unless($user->hasRole('Technicien') && $ticket->current_status === 'EN COURS' && $ticket->assignments()->where('technician_id', $user->technician?->id)->exists(), 403);
        if ($data['status'] === 'RÉSOLU' && ! $ticket->comments()->where('user_id', $user->id)->whereIn('type', ['diagnostic', 'technical_report'])->exists()) {
            abort(422, 'Un commentaire ou rapport technique est requis avant de proposer la résolution.');
        }
        $pending = TicketStatusRequest::create(['ticket_id' => $ticket->id, 'requested_by' => $user->id, 'requested_status' => $data['status'], 'reason' => $data['reason']]);
        $label = match ($data['status']) { 'EN PAUSE' => 'mise en pause', 'RÉSOLU' => 'résolution', default => 'mise en attente' };
        User::role('Chef de Service')->get()->each->notify(new TicketWorkflowNotification($ticket, "Demande de {$label}", "Une demande de {$label} nécessite votre validation sur le ticket numéro {$ticket->ticket_number}.", 'hold_request'));
        StatusHistory::create(['ticket_id' => $ticket->id, 'status_before' => 'EN COURS', 'status_after' => 'DEMANDE '.$data['status'], 'set_by' => $user->id, 'comment' => $data['reason']]);
        return response()->json($pending->load('requester'), 201);
    }

    public function reviewHold(Request $request, Ticket $ticket, TicketStatusRequest $statusRequest)
    {
        abort_unless($statusRequest->ticket_id === $ticket->id && $statusRequest->state === 'pending', 404);
        abort_unless($request->user()->hasRole('Chef de Service'), 403);
        $data = $request->validate(['approve' => 'required|boolean', 'comment' => 'nullable|string|max:2000']);
        $statusRequest->update(['state' => $data['approve'] ? 'approved' : 'refused', 'reviewed_by' => $request->user()->id, 'reviewed_at' => now(), 'review_comment' => $data['comment'] ?? null]);
        $newStatus = $data['approve'] ? $statusRequest->requested_status : 'EN COURS';
        $oldStatus = $ticket->current_status;
        if ($data['approve']) {
            $ticket->update($this->statusAttributes($ticket, $newStatus, $request->user()->id, $statusRequest->reason));
            if ($newStatus === 'EN ATTENTE') {
                User::role('ADS')->get()->each->notify(new TicketWorkflowNotification($ticket, 'Information client requise', "Le ticket numéro {$ticket->ticket_number} nécessite une information du client.", 'waiting_client'));
            }
        }
        StatusHistory::create(['ticket_id' => $ticket->id, 'status_before' => $oldStatus, 'status_after' => $newStatus, 'set_by' => $request->user()->id, 'comment' => ($data['comment'] ?? null) ?: ($data['approve'] ? 'Demande approuvée.' : 'Demande refusée.')]);
        if ($data['approve']) $this->notifyStatusChange($ticket->fresh(), $newStatus, $request->user()->id);
        $statusRequest->requester->notify(new TicketWorkflowNotification($ticket->fresh(), $data['approve'] ? 'Demande approuvée' : 'Demande refusée', "Ticket {$ticket->ticket_number} : ".($data['approve'] ? $newStatus : 'le travail reste EN COURS').'.', 'hold_review'));
        return response()->json($statusRequest->fresh()->load(['requester', 'reviewer']));
    }

    public function dashboard(Request $request, SlaService $sla)
    {
        $user = $request->user();

        $baseQuery = Ticket::query();
        if ($user->hasRole('Technicien')) {
            $technicianId = $user->technician?->id;
            $baseQuery->whereHas('assignments', fn($q) => $q->where('technician_id', $technicianId));
        }

        $stats = [
            'total' => (clone $baseQuery)->count(),
            'ouverts' => (clone $baseQuery)->where('current_status', '!=', 'FERMÉ')->count(),
            'fermes' => (clone $baseQuery)->where('current_status', 'FERMÉ')->count(),
            'en_attente' => (clone $baseQuery)->where('current_status', 'EN ATTENTE')->count(),
            'en_reparation' => (clone $baseQuery)->where('current_status', 'EN COURS')->count(),
            'nouveaux' => (clone $baseQuery)->where('current_status', 'NOUVEAU')->count(),
            'nb_technicians' => \App\Models\Technician::count(),
            'expires_soon' => (clone $baseQuery)->whereBetween('sla_due_at', [now(), now()->addHours(12)])->where('current_status', '!=', 'FERMÉ')->count(),
            'expired' => (clone $baseQuery)->where('sla_due_at', '<', now())->where('current_status', '!=', 'FERMÉ')->count(),
            'sla_compliance_rate' => $this->slaComplianceRate(clone $baseQuery),
        ];

        $recentTickets = (clone $baseQuery)
            ->with('client')
            ->orderBy('created_at', 'desc')
            ->limit(5)
            ->get();

        $recentActivity = ActivityLog::with('user')
            ->orderBy('created_at', 'desc')
            ->limit(10)
            ->get();

        $recentTickets->each(fn ($ticket) => $ticket->setAttribute('sla', $sla->payload($ticket)));

        // Temporal trends for Chef de Service / Admin charts
        $weeklyTrend = [];
        for ($i = 6; $i >= 0; $i--) {
            $date = Carbon::today()->subDays($i);
            $dayName = $date->locale('fr')->isoFormat('dd');
            $created = (clone $baseQuery)->whereDate('created_at', $date)->count();
            $resolved = (clone $baseQuery)->whereDate('resolved_at', $date)->count();
            $weeklyTrend[] = [
                'day' => ucfirst($dayName),
                'date' => $date->format('Y-m-d'),
                'created' => $created,
                'resolved' => $resolved,
            ];
        }

        $monthlyTrend = [];
        for ($w = 3; $w >= 0; $w--) {
            $start = Carbon::now()->subWeeks($w)->startOfWeek();
            $end = (clone $start)->endOfWeek();
            $label = "Sem. " . (4 - $w);
            $created = (clone $baseQuery)->whereBetween('created_at', [$start, $end])->count();
            $resolved = (clone $baseQuery)->whereBetween('resolved_at', [$start, $end])->count();
            $monthlyTrend[] = [
                'week' => $label,
                'created' => $created,
                'resolved' => $resolved,
            ];
        }

        $ticketsExpiringSoon = (clone $baseQuery)
            ->with(['client', 'devices', 'assignments.technician.user'])
            ->whereBetween('sla_due_at', [now(), now()->addHours(12)])
            ->where('current_status', '!=', 'FERMÉ')
            ->limit(10)->get();

        $ticketsExpired = (clone $baseQuery)
            ->with(['client', 'devices', 'assignments.technician.user'])
            ->where('sla_due_at', '<', now())
            ->where('current_status', '!=', 'FERMÉ')
            ->limit(10)->get();

        $ticketsExpiringSoon->each(fn ($t) => $t->setAttribute('sla', $sla->payload($t)));
        $ticketsExpired->each(fn ($t) => $t->setAttribute('sla', $sla->payload($t)));
        // A ticket stays ready for restitution after client notification, until
        // ADS confirms collection and changes it to FERMÉ.
        $readyForPickup = (clone $baseQuery)->with(['client', 'devices'])
            ->where('current_status', 'RÉSOLU')
            ->latest('resolved_at')->limit(50)->get();

        return response()->json([
            'stats' => $stats,
            'recent_tickets' => $recentTickets,
            'recent_activity' => $recentActivity,
            'chart_weekly' => $weeklyTrend,
            'chart_monthly' => $monthlyTrend,
            'tickets_expiring_soon' => $ticketsExpiringSoon,
            'tickets_expired' => $ticketsExpired,
            'ready_for_pickup' => $readyForPickup,
        ]);
    }

    private function slaComplianceRate($query): float
    {
        $resolved = $query->whereNotNull('resolved_at')->get(['resolved_at', 'sla_due_at']);
        if ($resolved->isEmpty()) return 100;
        return round($resolved->filter(fn ($t) => $t->resolved_at->lessThanOrEqualTo($t->sla_due_at))->count() * 100 / $resolved->count(), 1);
    }

    public function sendEmailCommunication(Request $request, Ticket $ticket, ClientEmailService $email)
    {
        $user = $request->user();
        abort_unless($user->hasAnyRole(['ADS', 'Chef de Service', 'Administrateur']) || $user->hasPermissionTo('notify_clients'), 403, 'Action non autorisée.');

        $request->validate([
            'subject' => 'required|string|max:255',
            'message' => 'required|string|max:4000',
            'recipient' => 'nullable|string',
        ]);

        $client = $ticket->client;
        abort_unless($client, 422, 'Aucun client associé à ce ticket.');

        $recipient = trim($request->input('recipient') ?: ($client->email ?: ''));
        abort_if(!$recipient || !filter_var($recipient, FILTER_VALIDATE_EMAIL), 422, 'Adresse e-mail du client non renseignée ou invalide.');

        $subject = $request->subject;
        $messageText = $request->message;

        $result = $email->send($recipient, $subject, $messageText);

        $status = $result['status'] ?? 'accepted';
        $errorMessage = $result['error_message'] ?? null;
        $providerMsgId = $result['provider_message_id'] ?? null;
        $transport = $result['transport'] ?? 'smtp';

        $log = TicketNotificationLog::create([
            'ticket_id' => $ticket->id,
            'sent_by' => $user->id,
            'channel' => 'email',
            'kind' => 'client_communication',
            'status' => $status,
            'recipient' => $recipient,
            'subject' => $subject,
            'provider' => $transport,
            'provider_message_id' => $providerMsgId,
            'message' => $messageText,
            'error_message' => $errorMessage,
            'sent_at' => now(),
            'delivered_at' => $status === 'delivered' ? now() : null,
        ]);

        if ($status === 'failed') {
            return response()->json([
                'message' => 'Échec de l\'envoi e-mail : ' . ($errorMessage ?: 'Erreur du fournisseur SMTP.'),
                'communication' => $log->fresh()->load('sender'),
            ], 502);
        }

        $ticket->update(['client_notified_at' => now()]);

        StatusHistory::create([
            'ticket_id' => $ticket->id,
            'status_before' => $ticket->current_status,
            'status_after' => $ticket->current_status,
            'set_by' => $user->id,
            'comment' => "E-mail envoyé au client ({$recipient}) — Statut: " . strtoupper($status) . ($providerMsgId ? " (ID: {$providerMsgId})" : ""),
        ]);

        $responseMsg = match ($status) {
            'simulation' => 'Mode simulation — aucun e-mail réel n\'a été envoyé.',
            'accepted' => 'E-mail accepté par Gmail SMTP.',
            'delivered' => 'E-mail livré au destinataire.',
            default => 'E-mail traité avec succès.',
        };

        return response()->json([
            'message' => $responseMsg,
            'communication' => $log->fresh()->load('sender'),
        ]);
    }

    public function sendSmsCommunication(Request $request, Ticket $ticket, ClientSmsService $sms)
    {
        $user = $request->user();
        abort_unless($user->hasAnyRole(['ADS', 'Chef de Service', 'Administrateur']) || $user->hasPermissionTo('notify_clients'), 403, 'Action non autorisée.');

        $request->validate([
            'message' => 'required|string|max:1600',
            'recipient' => 'nullable|string',
        ]);

        $client = $ticket->client;
        abort_unless($client, 422, 'Aucun client associé à ce ticket.');

        $rawRecipient = trim($request->input('recipient') ?: ($client->phone_primary ?: ''));
        abort_if(!$rawRecipient, 422, 'Numéro de téléphone client non renseigné.');

        $formattedRecipient = $sms->formatPhoneNumber($rawRecipient);
        abort_if(!$sms->isValidPhoneNumber($rawRecipient), 422, "Le numéro de téléphone '{$rawRecipient}' est invalide.");

        $messageText = $request->message;

        $result = $sms->send($formattedRecipient, $messageText);

        $status = $result['status'] ?? 'queued';
        $errorMessage = $result['error_message'] ?? null;
        $providerMsgId = $result['provider_message_id'] ?? null;
        $provider = $result['provider'] ?? 'twilio';
        $finalRecipient = $result['recipient'] ?? $formattedRecipient;

        $log = TicketNotificationLog::create([
            'ticket_id' => $ticket->id,
            'sent_by' => $user->id,
            'channel' => 'sms',
            'kind' => 'client_communication',
            'status' => $status,
            'recipient' => $finalRecipient,
            'subject' => null,
            'provider' => $provider,
            'provider_message_id' => $providerMsgId,
            'message' => $messageText,
            'error_message' => $errorMessage,
            'sent_at' => now(),
            'delivered_at' => $status === 'delivered' ? now() : null,
        ]);

        $providerName = match (strtolower($provider)) {
            'africastalking' => 'Africa\'s Talking',
            'twilio'         => 'Twilio',
            default          => strtoupper($provider ?: 'SMS'),
        };

        if ($status === 'failed') {
            return response()->json([
                'message' => 'Échec de l\'envoi SMS : ' . ($errorMessage ?: "Erreur du fournisseur {$providerName}."),
                'communication' => $log->fresh()->load('sender'),
            ], 502);
        }

        $ticket->update(['client_notified_at' => now()]);

        StatusHistory::create([
            'ticket_id' => $ticket->id,
            'status_before' => $ticket->current_status,
            'status_after' => $ticket->current_status,
            'set_by' => $user->id,
            'comment' => "SMS transmis au client ({$finalRecipient}) via {$providerName} — Statut: " . strtoupper($status) . ($providerMsgId ? " (ID: {$providerMsgId})" : ""),
        ]);

        $responseMsg = match ($status) {
            'simulation' => 'Mode simulation — aucun SMS réel n\'a été envoyé.',
            'accepted', 'queued', 'sending', 'sent' => "SMS accepté par le service SMS ({$providerName}).",
            'delivered' => 'SMS livré au destinataire.',
            default => 'SMS traité avec succès.',
        };

        return response()->json([
            'message' => $responseMsg,
            'communication' => $log->fresh()->load('sender'),
        ]);
    }

    public function getCommunicationsHistory(Ticket $ticket)
    {
        $user = request()->user();
        abort_unless($user->hasAnyRole(['ADS', 'Chef de Service', 'Administrateur']) || $user->hasPermissionTo('notify_clients'), 403);

        $logs = TicketNotificationLog::with('sender')
            ->where('ticket_id', $ticket->id)
            ->whereIn('channel', ['email', 'sms'])
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json($logs);
    }

    public function notifyClient(Request $request, Ticket $ticket, ClientEmailService $email, ClientSmsService $sms)
    {
        $request->validate(['channel' => 'required|in:email,sms', 'message' => 'nullable|string|max:2000', 'subject' => 'nullable|string|max:255']);
        
        if ($request->channel === 'email') {
            $request->merge([
                'subject' => $request->subject ?: "InTek SAV — Mise à jour ticket #{$ticket->ticket_number}",
                'message' => $request->message ?: "Bonjour {$ticket->client->name}, votre dossier #{$ticket->ticket_number} a été mis à jour par InTek SAV.",
            ]);
            return $this->sendEmailCommunication($request, $ticket, $email);
        }

        $request->merge([
            'message' => $request->message ?: "Bonjour {$ticket->client->name}, votre dossier #{$ticket->ticket_number} a été mis à jour par InTek SAV.",
        ]);
        return $this->sendSmsCommunication($request, $ticket, $sms);
    }
}
