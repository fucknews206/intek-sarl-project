<?php

namespace Database\Seeders;

use App\Models\Technician;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

/** Comptes de démonstration sans tickets, clients ou référentiels métier. */
class AccountsSeeder extends Seeder
{
    public function run(): void
    {
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();
        foreach (['manage_users', 'create_tickets', 'edit_tickets', 'print_tickets', 'close_tickets', 'assign_tickets', 'validate_diagnostics', 'validate_repairs', 'manage_technicians', 'perform_diagnostics', 'perform_repairs', 'add_comments', 'view_audit_logs'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
        $admin = Role::firstOrCreate(['name' => 'Administrateur', 'guard_name' => 'web']);
        $admin->syncPermissions(['manage_users', 'view_audit_logs']);
        $ads = Role::firstOrCreate(['name' => 'ADS', 'guard_name' => 'web']);
        $ads->syncPermissions(['create_tickets', 'edit_tickets', 'print_tickets', 'close_tickets']);
        $chef = Role::firstOrCreate(['name' => 'Chef de Service', 'guard_name' => 'web']);
        $chef->syncPermissions(['assign_tickets', 'validate_diagnostics', 'validate_repairs', 'manage_technicians', 'add_comments']);
        $tech = Role::firstOrCreate(['name' => 'Technicien', 'guard_name' => 'web']);
        $tech->syncPermissions(['perform_diagnostics', 'perform_repairs', 'add_comments']);

        foreach ([
            ['Admin InTek', 'admin@sav.local', 'Admin@2026', $admin],
            ['ADS InTek', 'ads@sav.local', 'Ads@2026', $ads],
            ['Chef Service InTek', 'chef@sav.local', 'Chef@2026', $chef],
        ] as [$name, $email, $password, $role]) {
            $user = User::updateOrCreate(['email' => $email], ['name' => $name, 'password' => Hash::make($password)]);
            $user->syncRoles([$role]);
        }
        foreach ([
            ['Marc Ebolo', 'tech1@sav.local'], ['Jean Tchakounté', 'tech2@sav.local'], ['Christian Nlate', 'tech3@sav.local'], ['Paul Biya', 'tech4@sav.local'], ['Pierre Ondoa', 'tech5@sav.local'],
        ] as [$name, $email]) {
            $user = User::updateOrCreate(['email' => $email], ['name' => $name, 'password' => Hash::make('Tech@2026')]);
            $user->syncRoles([$tech]);
            Technician::firstOrCreate(['user_id' => $user->id]);
        }
    }
}
