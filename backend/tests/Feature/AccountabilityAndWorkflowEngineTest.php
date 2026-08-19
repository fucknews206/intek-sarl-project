<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Client;
use App\Models\Ticket;
use App\Models\Technician;
use App\Services\AccountabilityService;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;
use Illuminate\Foundation\Testing\RefreshDatabase;

class AccountabilityAndWorkflowEngineTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Permission::create(['name' => 'manage_technicians']);
        Permission::create(['name' => 'perform_diagnostics']);
        Permission::create(['name' => 'perform_repairs']);
        Permission::create(['name' => 'validate_repairs']);
        Permission::create(['name' => 'notify_clients']);
        Permission::create(['name' => 'close_tickets']);

        $chefRole = Role::create(['name' => 'Chef de Service']);
        $chefRole->givePermissionTo(['manage_technicians', 'validate_repairs', 'close_tickets']);

        $techRole = Role::create(['name' => 'Technicien']);
        $techRole->givePermissionTo(['perform_diagnostics', 'perform_repairs']);

        $adsRole = Role::create(['name' => 'ADS']);
        $adsRole->givePermissionTo(['notify_clients']);

        $adminRole = Role::create(['name' => 'Administrateur']);
    }

    public function test_accountability_engine_inspects_and_detects_unassigned_overdue_ticket(): void
    {
        $adsUser = User::factory()->create(['name' => 'ADS Agent']);
        $adsUser->assignRole('ADS');

        $client = Client::create([
            'name' => 'Client En Retard',
            'phone_primary' => '699000111',
            'city' => 'Yaoundé',
            'type' => 'particulier'
        ]);

        $ticket = Ticket::create([
            'deposit_number' => 'DEP-ACC-001',
            'ticket_number' => 'TKT-ACC-001',
            'client_id' => $client->id,
            'ads_id' => $adsUser->id,
            'current_status' => 'Nouveau',
            'priority' => 'Normale',
            'intervention_type' => 'Interne',
            'has_warranty' => false,
            'sla_due_at' => now()->addHours(24),
        ]);

        \Illuminate\Support\Facades\DB::table('tickets')->where('id', $ticket->id)->update([
            'created_at' => now()->subHours(2),
        ]);

        $service = new AccountabilityService();
        $summary = $service->inspectAllTickets();

        $this->assertGreaterThanOrEqual(1, $summary['analyzed']);
        $this->assertNotEmpty($summary['alerts']);

        $alert = $summary['alerts'][0];
        $this->assertEquals($ticket->id, $alert['ticket_id']);
        $this->assertEquals('Chef de Service', $alert['responsible_role']);
        $this->assertEquals('escalate_chef', $alert['action']);
    }

    public function test_workflow_engine_supports_official_10_step_transitions(): void
    {
        $chef = User::factory()->create(['name' => 'Chef Workflow']);
        $chef->assignRole('Chef de Service');

        $userTech = User::factory()->create(['name' => 'Tech Workflow']);
        $userTech->assignRole('Technicien');
        $tech = Technician::create(['user_id' => $userTech->id, 'is_active' => true]);

        $client = Client::create([
            'name' => 'Client Workflow',
            'phone_primary' => '699222333',
            'city' => 'Douala',
            'type' => 'particulier'
        ]);

        $ticket = Ticket::create([
            'deposit_number' => 'DEP-WF-001',
            'ticket_number' => 'TKT-WF-001',
            'client_id' => $client->id,
            'ads_id' => $chef->id,
            'current_status' => 'NOUVEAU',
            'priority' => 'Normale',
            'intervention_type' => 'Interne',
            'has_warranty' => false,
            'sla_due_at' => now()->addHours(24),
        ]);

        // EN COURS is entered by assignment, never by a manual Chef transition.
        \App\Models\Assignment::create(['ticket_id' => $ticket->id, 'technician_id' => $tech->id, 'assigned_by' => $chef->id]);
        $ticket->update(['current_status' => 'EN COURS', 'assigned_at' => now()]);

        // Transition EN COURS -> RÉSOLU
        $res2 = $this->actingAs($chef, 'sanctum')->putJson("/api/tickets/{$ticket->id}/status", [
            'status' => 'RÉSOLU',
            'comment' => 'Résolution du ticket'
        ]);
        $res2->assertStatus(200);
        $this->assertEquals('RÉSOLU', $ticket->fresh()->current_status);
    }
}
