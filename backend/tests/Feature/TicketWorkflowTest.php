<?php

namespace Tests\Feature;

use App\Models\Assignment;
use App\Models\Client;
use App\Models\Technician;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class TicketWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private function userWithPermission(string $permission): User
    {
        $role = Role::firstOrCreate(['name' => $permission]);
        $permissionModel = Permission::firstOrCreate(['name' => $permission]);
        $role->givePermissionTo($permissionModel);

        $user = User::factory()->create();
        $user->assignRole($role);

        return $user;
    }

    private function ticket(string $status = 'Nouveau'): Ticket
    {
        $ads = User::factory()->create();
        $client = Client::create([
            'name' => 'Client test', 'phone_primary' => '600000000',
            'type' => 'particulier', 'city' => 'Yaoundé',
        ]);

        return Ticket::create([
            'deposit_number' => 'DEP-TEST-'.uniqid(),
            'ticket_number' => 'TKT-TEST-'.uniqid(),
            'client_id' => $client->id, 'ads_id' => $ads->id,
            'current_status' => $status, 'priority' => 'Normale',
            'intervention_type' => 'Interne', 'has_warranty' => false,
        ]);
    }

    public function test_only_the_assigned_technician_can_start_a_diagnostic(): void
    {
        $roleTech = Role::firstOrCreate(['name' => 'Technicien']);
        Permission::firstOrCreate(['name' => 'perform_diagnostics']);
        $roleTech->givePermissionTo('perform_diagnostics');

        $ticket = $this->ticket('EN COURS');
        $assignedUser = User::factory()->create();
        $assignedUser->assignRole($roleTech);

        $otherUser = User::factory()->create();
        $otherUser->assignRole($roleTech);

        $assignedTechnician = Technician::create(['user_id' => $assignedUser->id]);
        Technician::create(['user_id' => $otherUser->id]);

        Assignment::create([
            'ticket_id' => $ticket->id,
            'technician_id' => $assignedTechnician->id,
            'assigned_by' => $ticket->ads_id,
        ]);

        $this->actingAs($otherUser, 'sanctum')
            ->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'EN COURS'])
            ->assertForbidden();

        $ticket->update(['current_status' => 'EN PAUSE']);

        $this->actingAs($assignedUser, 'sanctum')
            ->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'EN COURS'])
            ->assertForbidden();
    }

    public function test_invalid_workflow_transition_is_rejected(): void
    {
        $roleAds = Role::firstOrCreate(['name' => 'ADS']);
        Permission::firstOrCreate(['name' => 'close_tickets']);
        $roleAds->givePermissionTo('close_tickets');

        $ticket = $this->ticket('NOUVEAU');
        $ads = User::factory()->create();
        $ads->assignRole($roleAds);

        $this->actingAs($ads, 'sanctum')
            ->putJson("/api/tickets/{$ticket->id}/status", ['status' => 'FERMÉ'])
            ->assertForbidden();
    }

    public function test_technician_cannot_view_an_unassigned_ticket(): void
    {
        $ticket = $this->ticket();
        $technicianUser = User::factory()->create();
        $role = Role::firstOrCreate(['name' => 'Technicien']);
        $technicianUser->assignRole($role);
        Technician::create(['user_id' => $technicianUser->id]);

        $this->actingAs($technicianUser, 'sanctum')
            ->getJson("/api/tickets/{$ticket->id}")
            ->assertForbidden();
    }
}
