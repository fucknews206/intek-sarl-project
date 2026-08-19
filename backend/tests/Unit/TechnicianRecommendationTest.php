<?php

namespace Tests\Unit;

use Tests\TestCase;
use App\Models\Ticket;
use App\Models\Technician;
use App\Models\User;
use App\Models\TicketDevice;
use App\Services\SlaService;
use Illuminate\Foundation\Testing\RefreshDatabase;

class TechnicianRecommendationTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_recommends_technician_with_matching_skill_and_explanation(): void
    {
        $user1 = User::factory()->create(['name' => 'Tech Expert']);
        $tech1 = Technician::create(['user_id' => $user1->id, 'is_active' => true]);
        $tech1->skills()->create(['category' => 'Ordinateur']);

        $user2 = User::factory()->create(['name' => 'Tech General']);
        $tech2 = Technician::create(['user_id' => $user2->id, 'is_active' => true]);
        $tech2->skills()->create(['category' => 'Imprimante']);

        $client = \App\Models\Client::create([
            'name' => 'Client Test',
            'phone_primary' => '690000000',
            'city' => 'Yaoundé',
            'type' => 'particulier'
        ]);

        $ticket = Ticket::create([
            'deposit_number' => 'DEP-TEST-001',
            'ticket_number' => 'TKT-TEST-001',
            'client_id' => $client->id,
            'ads_id' => $user1->id,
            'current_status' => 'Nouveau',
            'priority' => 'Normale',
            'intervention_type' => 'Interne',
            'has_warranty' => false,
            'sla_due_at' => now()->addHours(24),
        ]);
        TicketDevice::create([
            'ticket_id' => $ticket->id,
            'category' => 'Ordinateur',
            'defect_description' => 'Ecran noir',
        ]);

        $slaService = new SlaService();
        $recommendations = $slaService->recommend($ticket);

        $this->assertNotEmpty($recommendations);
        $topRec = $recommendations[0];

        $this->assertEquals($tech1->id, $topRec['technician']->id);
        $this->assertTrue($topRec['specialty_match']);
        $this->assertStringContainsString('Expert certifié sur la catégorie Ordinateur', $topRec['reasons'][0]);
        $this->assertNotEmpty($topRec['explanation']);
    }
}
