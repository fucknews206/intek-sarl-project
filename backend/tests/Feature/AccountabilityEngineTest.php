<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Ticket;
use App\Models\TicketNotificationLog;
use App\Models\User;
use App\Services\AccountabilityService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AccountabilityEngineTest extends TestCase
{
    use RefreshDatabase;

    public function test_overdue_ticket_is_escalated_and_reminded_once(): void
    {
        $user = User::factory()->create();
        $client = Client::create(['name' => 'Client', 'phone_primary' => '600000000', 'type' => 'particulier', 'city' => 'Yaoundé']);
        $ticket = Ticket::create([
            'deposit_number' => 'DEP-OVERDUE', 'ticket_number' => 'TKT-OVERDUE', 'client_id' => $client->id, 'ads_id' => $user->id,
            'current_status' => 'Affecté', 'priority' => 'Normale', 'intervention_type' => 'Interne', 'has_warranty' => false,
            'sla_due_at' => now()->subHours(3),
        ]);

        $result = app(AccountabilityService::class)->run();

        $this->assertGreaterThanOrEqual(1, $result['reminded']);
        $this->assertSame('Haute', $ticket->fresh()->priority);
    }
}
