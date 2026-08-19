<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Assignment;
use App\Models\Comment;
use App\Models\Technician;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class CommentAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_ads_cannot_comment_even_when_the_legacy_permission_exists(): void
    {
        $permission = Permission::create(['name' => 'add_comments']);
        $role = Role::create(['name' => 'ADS']);
        $role->givePermissionTo($permission);
        $ads = User::factory()->create();
        $ads->assignRole($role);
        $client = Client::create(['name' => 'Client', 'phone_primary' => '600000000', 'type' => 'particulier', 'city' => 'Yaoundé']);
        $ticket = Ticket::create(['deposit_number' => 'DEP-1', 'ticket_number' => 'TKT-1', 'client_id' => $client->id, 'ads_id' => $ads->id, 'current_status' => 'Nouveau', 'priority' => 'Normale', 'intervention_type' => 'Interne', 'has_warranty' => false]);

        $this->actingAs($ads, 'sanctum')->postJson("/api/tickets/{$ticket->id}/comments", ['content' => 'note', 'type' => 'comment'])->assertForbidden();
    }

    public function test_comment_visibility_is_limited_by_role_and_technician_identity(): void
    {
        $chefRole = Role::firstOrCreate(['name' => 'Chef de Service']);
        $techRole = Role::firstOrCreate(['name' => 'Technicien']);
        $adsRole = Role::firstOrCreate(['name' => 'ADS']);
        $ads = User::factory()->create(); $ads->assignRole($adsRole);
        $chef = User::factory()->create(); $chef->assignRole($chefRole);
        $tech = User::factory()->create(); $tech->assignRole($techRole);
        $otherTech = User::factory()->create(); $otherTech->assignRole($techRole);
        $technician = Technician::create(['user_id' => $tech->id]);
        $otherTechnician = Technician::create(['user_id' => $otherTech->id]);
        $client = Client::create(['name' => 'Client', 'phone_primary' => '600000001', 'type' => 'particulier', 'city' => 'Yaoundé']);
        $ticket = Ticket::create(['deposit_number' => 'DEP-COMMENT', 'ticket_number' => 'TKT-COMMENT', 'client_id' => $client->id, 'ads_id' => $ads->id, 'current_status' => 'EN COURS', 'priority' => 'Normale', 'intervention_type' => 'Interne', 'has_warranty' => false]);
        Assignment::create(['ticket_id' => $ticket->id, 'technician_id' => $technician->id, 'assigned_by' => $chef->id]);
        Assignment::create(['ticket_id' => $ticket->id, 'technician_id' => $otherTechnician->id, 'assigned_by' => $chef->id]);
        Comment::create(['ticket_id' => $ticket->id, 'user_id' => $tech->id, 'content' => 'Mon commentaire', 'type' => 'technical_report', 'is_internal' => true]);
        Comment::create(['ticket_id' => $ticket->id, 'user_id' => $otherTech->id, 'content' => 'Commentaire autre technicien', 'type' => 'technical_report', 'is_internal' => true]);
        Comment::create(['ticket_id' => $ticket->id, 'user_id' => $chef->id, 'content' => 'Note du Chef', 'type' => 'comment', 'is_internal' => false]);
        Comment::create(['ticket_id' => $ticket->id, 'user_id' => $ads->id, 'content' => 'Note ADS', 'type' => 'comment', 'is_internal' => false]);

        $this->actingAs($tech, 'sanctum')->getJson("/api/tickets/{$ticket->id}")
            ->assertOk()
            ->assertJsonFragment(['content' => 'Mon commentaire'])
            ->assertJsonFragment(['content' => 'Note du Chef'])
            ->assertJsonMissing(['content' => 'Commentaire autre technicien'])
            ->assertJsonMissing(['content' => 'Note ADS']);

        $this->actingAs($chef, 'sanctum')->getJson("/api/tickets/{$ticket->id}")
            ->assertOk()
            ->assertJsonFragment(['content' => 'Mon commentaire'])
            ->assertJsonFragment(['content' => 'Commentaire autre technicien'])
            ->assertJsonFragment(['content' => 'Note du Chef'])
            ->assertJsonFragment(['content' => 'Note ADS']);
    }
}
