<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Ticket;
use App\Models\TicketNotificationLog;
use App\Models\User;
use App\Services\ClientSmsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ClientSmsServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_sms_service_returns_simulation_status_by_default(): void
    {
        Config::set('services.sms.provider', 'simulation');

        $service = new ClientSmsService();
        $result = $service->send('+237699001122', 'Message SMS de test');

        $this->assertEquals('simulation', $result['status']);
        $this->assertStringStartsWith('SIM-SMS-', $result['provider_message_id']);
        $this->assertNull($result['error_message']);
        $this->assertStringContainsString('simulation', strtolower($result['message_text']));
    }

    public function test_sms_service_detects_incomplete_twilio_configuration(): void
    {
        Config::set('services.sms.provider', 'twilio');
        Config::set('services.sms.twilio_sid', null);
        Config::set('services.sms.twilio_token', null);

        $service = new ClientSmsService();
        $result = $service->send('+237699001122', 'Message SMS test Twilio');

        $this->assertEquals('failed', $result['status']);
        $this->assertNull($result['provider_message_id']);
        $this->assertNotNull($result['error_message']);
        $this->assertStringContainsString('Twilio incomplète', $result['error_message']);
    }

    public function test_notify_client_sms_creates_accurate_notification_log(): void
    {
        Config::set('services.sms.provider', 'simulation');

        $adsRole = Role::firstOrCreate(['name' => 'ADS']);
        $permission = Permission::firstOrCreate(['name' => 'notify_clients']);
        $adsRole->givePermissionTo($permission);

        $ads = User::factory()->create();
        $ads->assignRole($adsRole);

        $client = Client::create([
            'name' => 'Client Test SMS',
            'phone_primary' => '+237699001122',
            'city' => 'Douala',
            'type' => 'particulier',
        ]);

        $ticket = Ticket::create([
            'deposit_number' => 'DEP-SMS-001',
            'ticket_number' => 'TKT-SMS-001',
            'client_id' => $client->id,
            'ads_id' => $ads->id,
            'current_status' => 'RÉSOLU',
            'priority' => 'Normale',
            'intervention_type' => 'Interne',
            'has_warranty' => false,
        ]);

        $response = $this->actingAs($ads, 'sanctum')
            ->postJson("/api/tickets/{$ticket->id}/notify-client", [
                'channel' => 'sms',
                'message' => 'Votre matériel est réparé.',
            ]);

        $response->assertStatus(200);
        $response->assertJsonPath('communication.channel', 'sms');
        $response->assertJsonPath('communication.status', 'simulation');

        $this->assertDatabaseHas('ticket_notification_logs', [
            'ticket_id' => $ticket->id,
            'channel' => 'sms',
            'status' => 'simulation',
            'recipient' => '+237699001122',
        ]);
    }
}
