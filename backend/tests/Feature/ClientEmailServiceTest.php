<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Ticket;
use App\Models\TicketNotificationLog;
use App\Models\User;
use App\Services\ClientEmailService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ClientEmailServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_email_service_returns_simulation_status_for_log_driver(): void
    {
        Config::set('mail.default', 'log');

        $service = new ClientEmailService();
        $result = $service->send('expertsgp803@gmail.com', 'Test Subject', 'Test Message Content');

        $this->assertEquals('simulation', $result['status']);
        $this->assertStringStartsWith('SIM-', $result['provider_message_id']);
        $this->assertNull($result['error_message']);
        $this->assertStringContainsString('simulation', strtolower($result['message_text']));
    }

    public function test_email_service_handles_transport_exception(): void
    {
        Config::set('mail.default', 'smtp');
        Config::set('mail.mailers.smtp.host', '127.0.0.999'); // Invalid host to force failure

        $service = new ClientEmailService();
        $result = $service->send('expertsgp803@gmail.com', 'Test Failure', 'Message');

        $this->assertEquals('failed', $result['status']);
        $this->assertNull($result['provider_message_id']);
        $this->assertNotNull($result['error_message']);
    }

    public function test_notify_client_endpoint_records_accurate_status_without_false_sent(): void
    {
        Config::set('mail.default', 'log');

        $adsRole = Role::firstOrCreate(['name' => 'ADS']);
        $permission = Permission::firstOrCreate(['name' => 'notify_clients']);
        $adsRole->givePermissionTo($permission);

        $ads = User::factory()->create();
        $ads->assignRole($adsRole);

        $client = Client::create([
            'name' => 'Client Test Email',
            'phone_primary' => '690000000',
            'email' => 'expertsgp803@gmail.com',
            'city' => 'Yaoundé',
            'type' => 'particulier',
        ]);

        $ticket = Ticket::create([
            'deposit_number' => 'DEP-LOG-001',
            'ticket_number' => 'TKT-LOG-001',
            'client_id' => $client->id,
            'ads_id' => $ads->id,
            'current_status' => 'RÉSOLU',
            'priority' => 'Normale',
            'intervention_type' => 'Interne',
            'has_warranty' => false,
        ]);

        $response = $this->actingAs($ads, 'sanctum')
            ->postJson("/api/tickets/{$ticket->id}/notify-client", [
                'channel' => 'email',
                'message' => 'Appareil prêt à être récupéré.',
            ]);

        $response->assertStatus(200);
        $response->assertJsonPath('communication.status', 'simulation');
        $response->assertJsonPath('communication.recipient', 'expertsgp803@gmail.com');

        $this->assertDatabaseHas('ticket_notification_logs', [
            'ticket_id' => $ticket->id,
            'channel' => 'email',
            'status' => 'simulation',
            'recipient' => 'expertsgp803@gmail.com',
        ]);
    }
}
