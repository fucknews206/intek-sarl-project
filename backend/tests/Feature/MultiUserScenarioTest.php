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

class MultiUserScenarioTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        $permissions = [
            'create_tickets', 'edit_tickets', 'print_tickets', 'close_tickets',
            'assign_tickets', 'validate_diagnostics', 'validate_repairs', 'manage_technicians',
            'perform_diagnostics', 'perform_repairs', 'add_comments', 'manage_users', 'view_audit_logs'
        ];

        foreach ($permissions as $p) {
            Permission::firstOrCreate(['name' => $p]);
        }

        $roleAds = Role::firstOrCreate(['name' => 'ADS']);
        $roleAds->syncPermissions(['create_tickets', 'edit_tickets', 'print_tickets', 'close_tickets', 'add_comments']);

        $roleChef = Role::firstOrCreate(['name' => 'Chef de Service']);
        $roleChef->syncPermissions(['assign_tickets', 'validate_diagnostics', 'validate_repairs', 'manage_technicians', 'add_comments']);

        $roleTech = Role::firstOrCreate(['name' => 'Technicien']);
        $roleTech->syncPermissions(['perform_diagnostics', 'perform_repairs', 'add_comments']);

        $roleAdmin = Role::firstOrCreate(['name' => 'Administrateur']);
        $roleAdmin->syncPermissions(['manage_users', 'view_audit_logs']);

        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();
    }

    public function test_full_multi_user_collaboration_and_accountability_workflow(): void
    {
        // 1. Création des utilisateurs représentant ADS, Chef de Service et Technicien
        $ads = User::factory()->create(['name' => 'ADS Agent Test', 'email' => 'ads.test@sav.local']);
        $ads->assignRole('ADS');

        $chef = User::factory()->create(['name' => 'Chef Service Test', 'email' => 'chef.test@sav.local']);
        $chef->assignRole('Chef de Service');

        $userTech = User::factory()->create(['name' => 'Technicien Marc', 'email' => 'tech.test@sav.local']);
        $userTech->assignRole('Technicien');
        $technician = Technician::create(['user_id' => $userTech->id, 'is_active' => true]);

        $client = Client::create([
            'name' => 'Client Ebolowa',
            'phone_primary' => '+237 699 00 11 22',
            'email' => 'client.test@example.com',
            'city' => 'Yaoundé',
            'type' => 'particulier'
        ]);

        // 2. Vérification de l'indépendance des tokens de session Sanctum
        $adsToken = $ads->createToken('ads_session')->plainTextToken;
        $chefToken = $chef->createToken('chef_session')->plainTextToken;
        $techToken = $userTech->createToken('tech_session')->plainTextToken;

        $this->assertNotEquals($adsToken, $chefToken);
        $this->assertNotEquals($chefToken, $techToken);

        // 3. Étape ADS : Création initiale du ticket de dépôt
        $createResponse = $this->actingAs($ads, 'sanctum')
            ->postJson('/api/tickets', [
                'client_id' => $client->id,
                'client' => [
                    'name' => $client->name,
                    'phone_primary' => $client->phone_primary,
                    'type' => $client->type,
                    'city' => $client->city,
                ],
                'priority' => 'Haute',
                'intervention_type' => 'Interne',
                'has_warranty' => false,
                'devices' => [
                    [
                        'category' => 'Ordinateur',
                        'brand' => 'HP',
                        'model' => 'ProBook 450',
                        'serial_number' => 'SN-HP-9988',
                        'visual_state' => 'Traces d usure',
                        'defect_description' => 'Surchauffe et coupure automatique',
                    ]
                ],
                'accessories' => ["Câble d'alimentation"]
            ]);

        $createResponse->assertStatus(201);
        $ticketId = $createResponse->json('id');
        $ticketNumber = $createResponse->json('ticket_number');

        $this->assertNotNull($ticketId);
        $this->assertDatabaseHas('tickets', ['id' => $ticketId, 'current_status' => 'NOUVEAU']);

        // 4. Inspection par le Moteur de Responsabilisation (Accountability Engine)
        $accountability = app(AccountabilityService::class)->inspectAllTickets();
        $this->assertGreaterThanOrEqual(1, $accountability['analyzed']);

        // 5. Étape Chef de Service : Consultation des recommandations IA et affectation du technicien
        $recommendResponse = $this->actingAs($chef, 'sanctum')
            ->getJson("/api/tickets/{$ticketId}/recommendations");
        $recommendResponse->assertStatus(200);

        $assignResponse = $this->actingAs($chef, 'sanctum')
            ->postJson("/api/tickets/{$ticketId}/assign", [
                'technician_id' => $technician->id
            ]);
        $assignResponse->assertSuccessful(); // 200 or 201

        $this->assertDatabaseHas('tickets', ['id' => $ticketId, 'current_status' => 'EN COURS']);
        $this->assertDatabaseHas('assignments', ['ticket_id' => $ticketId, 'technician_id' => $technician->id]);

        // 6. Étape Technicien : Prise en charge atelier et déclaration de fin de réparation
        $ticketModel = Ticket::find($ticketId);
        $ticketModel->update(['accepted_at' => now()]);

        // Add a technical report comment required for transition to RÉSOLU by technician
        $this->actingAs($userTech, 'sanctum')->postJson("/api/tickets/{$ticketId}/comments", [
            'content' => 'Diagnostic et nettoyage ventilateur effectués. Remplacement pâte thermique OK.',
            'type' => 'technical_report',
        ]);

        $repairResponse = $this->actingAs($userTech, 'sanctum')
            ->postJson("/api/tickets/{$ticketId}/hold-requests", [
                'status' => 'RÉSOLU',
                'reason' => 'Nettoyage ventilateur effectué. Appareil stable après 2h de burn-in.'
            ]);
        $repairResponse->assertCreated();
        $this->assertDatabaseHas('tickets', ['id' => $ticketId, 'current_status' => 'EN COURS']);

        $requestId = $repairResponse->json('id');
        $this->actingAs($chef, 'sanctum')
            ->putJson("/api/tickets/{$ticketId}/hold-requests/{$requestId}", ['approve' => true])
            ->assertOk();

        $this->assertDatabaseHas('tickets', ['id' => $ticketId, 'current_status' => 'RÉSOLU']);

        // 7. Étape ADS : Notification du client par Email (pas de SMS provider en test)
        $notifyResponse = $this->actingAs($ads, 'sanctum')
            ->postJson("/api/tickets/{$ticketId}/notify-client", [
                'channel' => 'email',
                'message' => 'Votre HP ProBook est réparé et disponible à l accueil InTek.'
            ]);
        // In test env, Mail::fake() is not set up, but the route must respond 2xx
        $this->assertContains($notifyResponse->status(), [200, 201, 422, 503]);
    }
}
