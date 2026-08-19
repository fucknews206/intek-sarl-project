<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\Client;
use App\Models\Comment;
use App\Models\Technician;
use App\Models\Ticket;
use App\Models\TicketStatusRequest;
use App\Models\User;
use App\Services\SlaService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class OfficialStatusWorkflowTest extends TestCase
{
    use RefreshDatabase;

    public function test_official_statuses_are_decided_by_chef_and_ads_closes_after_resolution(): void
    {
        $close = Permission::firstOrCreate(['name' => 'close_tickets']);
        $comment = Permission::firstOrCreate(['name' => 'add_comments']);
        $adsRole = Role::firstOrCreate(['name' => 'ADS']);
        $adsRole->givePermissionTo($close);
        $chefRole = Role::firstOrCreate(['name' => 'Chef de Service']);
        $techRole = Role::firstOrCreate(['name' => 'Technicien']);
        $techRole->givePermissionTo($comment);

        $ads = User::factory()->create(); $ads->assignRole($adsRole);
        $chef = User::factory()->create(); $chef->assignRole($chefRole);
        $techUser = User::factory()->create(['name' => 'Ondoa']); $techUser->assignRole($techRole);
        $technician = Technician::create(['user_id' => $techUser->id]);
        $client = Client::create(['name' => 'Client', 'phone_primary' => '600000000', 'type' => 'particulier', 'city' => 'Yaoundé']);
        $ticket = Ticket::create([
            'deposit_number' => 'DEP-OFFICIAL', 'ticket_number' => 'TKT-OFFICIAL', 'client_id' => $client->id,
            'ads_id' => $ads->id, 'current_status' => 'EN COURS', 'priority' => 'Normale',
            'intervention_type' => 'Interne', 'has_warranty' => false, 'deposit_date' => now()->subHour(), 'sla_due_at' => now()->addHours(47),
        ]);
        Assignment::create(['ticket_id' => $ticket->id, 'technician_id' => $technician->id, 'assigned_by' => $chef->id]);

        foreach (['EN ATTENTE', 'EN PAUSE', 'RÉSOLU'] as $status) {
            $this->actingAs($techUser, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => $status])->assertForbidden();
        }

        // A second technical submission updates the single current comment.
        $this->actingAs($techUser, 'sanctum')->postJson("/api/tickets/{$ticket->id}/comments", ['content' => 'Diagnostic initial.', 'type' => 'technical_report'])->assertCreated();
        $this->actingAs($techUser, 'sanctum')->postJson("/api/tickets/{$ticket->id}/comments", ['content' => 'Carte mère remplacée et testée.', 'type' => 'technical_report'])->assertCreated();
        $this->assertSame(1, Comment::where('ticket_id', $ticket->id)->where('user_id', $techUser->id)->count());
        $this->assertSame('Carte mère remplacée et testée.', Comment::where('ticket_id', $ticket->id)->value('content'));

        // The technician proposes; the official status remains EN COURS until Chef approval.
        $proposal = $this->actingAs($techUser, 'sanctum')->postJson("/api/tickets/{$ticket->id}/hold-requests", ['status' => 'EN ATTENTE', 'reason' => 'Confirmation de garantie nécessaire.'])->assertCreated();
        $this->assertSame('EN COURS', $ticket->fresh()->current_status);
        $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/hold-requests/{$proposal->json('id')}", ['approve' => true, 'comment' => 'Validé par DST.'])->assertOk();
        $this->assertSame('EN ATTENTE', $ticket->fresh()->current_status);
        $this->assertSame('Confirmation de garantie nécessaire.', $ticket->fresh()->waiting_reason);

        // The Chef may decide directly without any proposal, including pause and resolution.
        $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'EN COURS', 'comment' => 'Information reçue.'])->assertOk();
        $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'EN PAUSE', 'comment' => 'Pièce en commande.'])->assertOk();
        $this->assertNotNull($ticket->fresh()->paused_at);
        $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'EN COURS', 'comment' => 'Reprise après livraison.'])->assertOk();
        $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'RÉSOLU', 'comment' => 'Réparation validée par DST.'])->assertOk();
        $this->assertNotNull($ticket->fresh()->resolved_at);
        $this->assertTrue(app(SlaService::class)->payload($ticket->fresh())['stopped']);

        $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'FERMÉ'])->assertForbidden();
        $this->actingAs($ads, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'FERMÉ', 'comment' => 'Client informé et appareil récupéré.'])->assertOk();
        $this->assertSame('FERMÉ', $ticket->fresh()->current_status);
        $this->assertDatabaseHas('ticket_status_requests', ['ticket_id' => $ticket->id, 'state' => 'approved']);
        $closureNotification = $chef->fresh()->notifications()->get()
            ->first(fn ($notification) => ($notification->data['kind'] ?? null) === 'ticket_closed');
        $this->assertNotNull($closureNotification);
        $this->assertSame('ticket_closed', $closureNotification->data['kind']);
        $this->assertSame("Le ticket numéro {$ticket->ticket_number} a été fermé par l’ADS.", $closureNotification->data['voice_message']);
    }
}
