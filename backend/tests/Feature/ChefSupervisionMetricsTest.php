<?php

namespace Tests\Feature;

use Tests\TestCase;
use App\Models\User;
use App\Models\Technician;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;
use Illuminate\Foundation\Testing\RefreshDatabase;

class ChefSupervisionMetricsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        
        Permission::create(['name' => 'manage_technicians']);
        $chefRole = Role::create(['name' => 'Chef de Service']);
        $chefRole->givePermissionTo('manage_technicians');
    }

    public function test_chef_de_service_can_access_technician_metrics_and_rankings(): void
    {
        $chef = User::factory()->create(['name' => 'Chef Test']);
        $chef->assignRole('Chef de Service');

        $user1 = User::factory()->create(['name' => 'Tech One']);
        $tech1 = Technician::create(['user_id' => $user1->id, 'is_active' => true]);

        $response = $this->actingAs($chef, 'sanctum')
            ->getJson('/api/technicians/metrics');

        $response->assertStatus(200);
        $response->assertJsonStructure([
            '*' => [
                'id',
                'name',
                'is_active',
                'open_tickets',
                'late_tickets',
                'sla_rate',
                'success_rate',
                'workload_percentage',
                'status_label',
                'rank'
            ]
        ]);
    }
}
