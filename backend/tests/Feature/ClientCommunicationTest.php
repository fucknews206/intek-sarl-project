<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Ticket;
use App\Models\TicketNotificationLog;
use App\Models\User;
use App\Services\ClientEmailService;
use App\Services\ClientSmsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;

use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ClientCommunicationTest extends TestCase
{
    use RefreshDatabase;

    protected User $adsUser;
    protected User $techUser;
    protected Ticket $ticket;
    protected Client $client;

    protected function setUp(): void
    {
        parent::setUp();

        $adsRole = Role::firstOrCreate(['name' => 'ADS']);
        $techRole = Role::firstOrCreate(['name' => 'Technicien']);
        $notifyPermission = Permission::firstOrCreate(['name' => 'notify_clients']);
        $adsRole->givePermissionTo($notifyPermission);

        $this->adsUser = User::factory()->create(['name' => 'Agent ADS']);
        $this->adsUser->assignRole($adsRole);

        $this->techUser = User::factory()->create(['name' => 'Technicien Test']);
        $this->techUser->assignRole($techRole);

        $this->client = Client::create([
            'name' => 'Jean Dupont',
            'phone_primary' => '+237679130566',
            'email' => 'jean.dupont@example.com',
            'city' => 'Douala',
            'type' => 'particulier',
        ]);

        $this->ticket = Ticket::create([
            'deposit_number' => 'DEP-COMM-001',
            'ticket_number' => 'TKT-COMM-001',
            'client_id' => $this->client->id,
            'ads_id' => $this->adsUser->id,
            'current_status' => 'EN ATTENTE',
            'waiting_reason' => 'Numéro de série illisible',
            'priority' => 'Normale',
            'intervention_type' => 'Interne',
            'has_warranty' => false,
        ]);
    }

    public function test_ads_can_send_email_communication_to_client(): void
    {
        Config::set('mail.default', 'log');

        $response = $this->actingAs($this->adsUser, 'sanctum')
            ->postJson("/api/tickets/{$this->ticket->id}/communications/email", [
                'subject' => 'InTek SAV — Information importante',
                'message' => 'Bonjour M. Dupont, merci de nous transmettre votre facture d\'achat.',
            ]);

        $response->assertStatus(200);
        $response->assertJsonPath('communication.channel', 'email');
        $response->assertJsonPath('communication.recipient', 'jean.dupont@example.com');
        $response->assertJsonPath('communication.status', 'simulation');

        $this->assertDatabaseHas('ticket_notification_logs', [
            'ticket_id' => $this->ticket->id,
            'channel' => 'email',
            'recipient' => 'jean.dupont@example.com',
            'subject' => 'InTek SAV — Information importante',
        ]);
    }

    public function test_ads_can_send_sms_communication_with_phone_formatting(): void
    {
        Config::set('services.sms.provider', 'simulation');

        $response = $this->actingAs($this->adsUser, 'sanctum')
            ->postJson("/api/tickets/{$this->ticket->id}/communications/sms", [
                'recipient' => '679130566', // Cameroonian 9-digit format without +237
                'message' => 'Bonjour, votre appareil est prêt.',
            ]);

        $response->assertStatus(200);
        $response->assertJsonPath('communication.channel', 'sms');
        $response->assertJsonPath('communication.recipient', '+237679130566');

        $this->assertDatabaseHas('ticket_notification_logs', [
            'ticket_id' => $this->ticket->id,
            'channel' => 'sms',
            'recipient' => '+237679130566',
        ]);
    }

    public function test_invalid_phone_number_returns_validation_error(): void
    {
        $response = $this->actingAs($this->adsUser, 'sanctum')
            ->postJson("/api/tickets/{$this->ticket->id}/communications/sms", [
                'recipient' => 'abc1234',
                'message' => 'Test message',
            ]);

        $response->assertStatus(422);
    }

    public function test_unauthorized_user_cannot_send_client_communications(): void
    {
        $response = $this->actingAs($this->techUser, 'sanctum')
            ->postJson("/api/tickets/{$this->ticket->id}/communications/sms", [
                'message' => 'Tentative non autorisée',
            ]);

        $response->assertStatus(403);
    }

    public function test_get_communications_history_returns_logs_for_ticket(): void
    {
        TicketNotificationLog::create([
            'ticket_id' => $this->ticket->id,
            'sent_by' => $this->adsUser->id,
            'channel' => 'sms',
            'status' => 'accepted',
            'recipient' => '+237679130566',
            'provider_message_id' => 'SM1234567890',
            'message' => 'Message SMS 1',
            'sent_at' => now(),
        ]);

        $response = $this->actingAs($this->adsUser, 'sanctum')
            ->getJson("/api/tickets/{$this->ticket->id}/communications");

        $response->assertStatus(200);
        $response->assertJsonCount(1);
        $response->assertJsonPath('0.provider_message_id', 'SM1234567890');
    }
}
