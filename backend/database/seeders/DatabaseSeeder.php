<?php

namespace Database\Seeders;

use App\Models\User;
use App\Models\Company;
use App\Models\Client;
use App\Models\Brand;
use App\Models\DeviceModel;
use App\Models\Accessory;
use App\Models\Ticket;
use App\Models\TicketDevice;
use App\Models\TicketAccessory;
use App\Models\Technician;
use App\Models\TechnicianSkill;
use App\Models\Assignment;
use App\Models\Comment;
use App\Models\StatusHistory;
use App\Models\ActivityLog;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;
use Spatie\Permission\Models\Permission;
use Carbon\Carbon;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Reset Spatie cached permissions
        app()[\Spatie\Permission\PermissionRegistrar::class]->forgetCachedPermissions();

        // 2. Create Permissions
        $permissions = [
            'manage_users',
            'create_tickets',
            'edit_tickets',
            'print_tickets',
            'close_tickets',
            'assign_tickets',
            'validate_diagnostics',
            'validate_repairs',
            'manage_technicians',
            'perform_diagnostics',
            'perform_repairs',
            'add_comments',
            'view_audit_logs',
        ];

        foreach ($permissions as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }

        // 3. Create Roles and Assign Permissions
        $roleAdmin = Role::firstOrCreate(['name' => 'Administrateur', 'guard_name' => 'web']);
        $roleAdmin->syncPermissions(['manage_users', 'view_audit_logs']);

        $roleAds = Role::firstOrCreate(['name' => 'ADS', 'guard_name' => 'web']);
        $roleAds->syncPermissions(['create_tickets', 'edit_tickets', 'print_tickets', 'close_tickets']);

        $roleChef = Role::firstOrCreate(['name' => 'Chef de Service', 'guard_name' => 'web']);
        $roleChef->syncPermissions([
            'assign_tickets', 
            'validate_diagnostics', 
            'validate_repairs', 
            'manage_technicians', 
            'add_comments'
        ]);

        $roleTech = Role::firstOrCreate(['name' => 'Technicien', 'guard_name' => 'web']);
        $roleTech->syncPermissions(['perform_diagnostics', 'perform_repairs', 'add_comments']);

        // 4. Create Employee Users
        // Admin
        $admin = User::create([
            'name' => 'Admin InTek',
            'email' => 'admin@sav.local',
            'password' => Hash::make('Admin@2026'),
        ]);
        $admin->assignRole ($roleAdmin);

        // ADS
        $ads = User::create([
            'name' => 'ADS InTek',
            'email' => 'ads@sav.local',
            'password' => Hash::make('Ads@2026'),
        ]);
        $ads->assignRole($roleAds);

        // Chef de Service
        $chef = User::create([
            'name' => 'Chef Service InTek',
            'email' => 'chef@sav.local',
            'password' => Hash::make('Chef@2026'),
        ]);
        $chef->assignRole($roleChef);

        // 5 Technicians
        $techNames = [
            'Marc Ebolo' => 'tech1@sav.local',
            'Jean Tchakounté' => 'tech2@sav.local',
            'Christian Nlate' => 'tech3@sav.local',
            'Paul Biya' => 'tech4@sav.local',
            'Pierre Ondoa' => 'tech5@sav.local',
        ];

        $skillsMap = [
            'tech1@sav.local' => ['Ordinateur', 'Serveur'],
            'tech2@sav.local' => ['Imprimante', 'Photocopieur'],
            'tech3@sav.local' => ['Réseau', 'Routeur'],
            'tech4@sav.local' => ['Téléphone', 'Tablette'],
            'tech5@sav.local' => ['Électronique', 'Onduleur'],
        ];

        $techModels = [];
        $i = 1;
        foreach ($techNames as $name => $email) {
            $userTech = User::create([
                'name' => $name,
                'email' => $email,
                'password' => Hash::make('Tech@2026'),
            ]);
            $userTech->assignRole($roleTech);

            $technician = Technician::create([
                'user_id' => $userTech->id,
            ]);

            $techModels[] = $technician;

            // Associate skills
            $skills = $skillsMap[$email];
            foreach ($skills as $skill) {
                TechnicianSkill::create([
                    'technician_id' => $technician->id,
                    'category' => $skill,
                ]);
            }
            $i++;
        }

        // 5. Create Brands and Models
        $brandsData = [
            'HP' => ['ProBook', 'EliteBook', 'LaserJet Pro', 'Smart Tank'],
            'Dell' => ['Latitude', 'OptiPlex', 'Vostro', 'PowerEdge'],
            'Lenovo' => ['ThinkPad', 'ThinkCentre', 'IdeaPad'],
            'Canon' => ['Pixma', 'imageRUNNER', 'LBP'],
            'Epson' => ['EcoTank', 'WorkForce'],
            'Samsung' => ['Galaxy Book', 'Monitor Odyssey'],
            'Cisco' => ['Catalyst Switch', 'Integrated Services Router'],
            'APC' => ['Smart-UPS', 'Back-UPS'],
        ];

        foreach ($brandsData as $bName => $modelsList) {
            $brand = Brand::create(['name' => $bName]);
            foreach ($modelsList as $mName) {
                DeviceModel::create([
                    'name' => $mName,
                    'brand_id' => $brand->id,
                ]);
            }
        }

        // 6. Accessories
        $accessories = [
            "Boîtier d'alimentation",
            "Câble d'alimentation",
            "Chargeur",
            "Batterie",
            "Souris",
            "Clavier",
            "Sacoche",
            "Cartouche",
            "CD",
            "Adaptateur",
            "Câble HDMI",
            "Câble Réseau (RJ45)",
        ];

        foreach ($accessories as $acc) {
            Accessory::create(['name' => $acc]);
        }

        // 7. Companies
        $companiesData = [
            ['name' => 'MTN Cameroon', 'address' => 'Boulevard de la Liberté, Douala'],
            ['name' => 'Orange Cameroun', 'address' => 'Rue Joss, Douala'],
            ['name' => 'UBA Cameroon', 'address' => 'Avenue Charles de Gaulle, Yaoundé'],
            ['name' => 'Cami Toyota', 'address' => 'Zone Industrielle de Bassa, Douala'],
            ['name' => 'Société Générale Cameroun', 'address' => 'Avenue de la Cathédrale, Yaoundé'],
        ];

        $companies = [];
        foreach ($companiesData as $c) {
            $companies[] = Company::create($c);
        }

        // 8. Clients
        $clientsData = [
            // Particulars
            ['name' => 'Alain Ndzana', 'phone_primary' => '+237 677 88 99 00', 'phone_secondary' => '+237 699 11 22 33', 'email' => 'alain.ndzana@gmail.com', 'type' => 'particulier', 'company_id' => null, 'address' => 'Bastos', 'city' => 'Yaoundé'],
            ['name' => 'Chantal Mbarga', 'phone_primary' => '+237 699 44 55 66', 'phone_secondary' => null, 'email' => 'chantal.mbarga@yahoo.fr', 'type' => 'particulier', 'company_id' => null, 'address' => 'Mvan', 'city' => 'Yaoundé'],
            ['name' => 'Jean-Pierre Tche', 'phone_primary' => '+237 655 22 33 44', 'phone_secondary' => null, 'email' => 'jp.tche@gmail.com', 'type' => 'particulier', 'company_id' => null, 'address' => 'Akwa', 'city' => 'Douala'],
            ['name' => 'Florence Etoa', 'phone_primary' => '+237 671 00 22 33', 'phone_secondary' => '+237 691 33 44 55', 'email' => 'florence.etoa@outlook.com', 'type' => 'particulier', 'company_id' => null, 'address' => 'Bonapriso', 'city' => 'Douala'],
            ['name' => 'David Nkolo', 'phone_primary' => '+237 680 11 22 33', 'phone_secondary' => null, 'email' => 'nkolo.david@gmail.com', 'type' => 'particulier', 'company_id' => null, 'address' => 'Biyem-Assi', 'city' => 'Yaoundé'],
            // Company Representatives
            ['name' => 'Marc Kamga (MTN)', 'phone_primary' => '+237 677 00 01 02', 'phone_secondary' => null, 'email' => 'm.kamga@mtn.cm', 'type' => 'entreprise', 'company_id' => 1, 'address' => 'Akwa', 'city' => 'Douala'],
            ['name' => 'Sophie Bella (Orange)', 'phone_primary' => '+237 699 90 91 92', 'phone_secondary' => null, 'email' => 'sophie.bella@orange.cm', 'type' => 'entreprise', 'company_id' => 2, 'address' => 'Bonanjo', 'city' => 'Douala'],
            ['name' => 'Emile Atangana (UBA)', 'phone_primary' => '+237 655 45 46 47', 'phone_secondary' => null, 'email' => 'emile.atangana@uba.com', 'type' => 'entreprise', 'company_id' => 3, 'address' => 'Hippodrome', 'city' => 'Yaoundé'],
            ['name' => 'Samuel Eto (Cami)', 'phone_primary' => '+237 670 12 13 14', 'phone_secondary' => null, 'email' => 's.eto@cami-toyota.cm', 'type' => 'entreprise', 'company_id' => 4, 'address' => 'Zone Industrielle', 'city' => 'Douala'],
            ['name' => 'Julienne Ngo (SG)', 'phone_primary' => '+237 691 88 89 90', 'phone_secondary' => null, 'email' => 'julienne.ngo@sgc.cm', 'type' => 'entreprise', 'company_id' => 5, 'address' => 'Centre Ville', 'city' => 'Yaoundé'],
        ];

        $clients = [];
        foreach ($clientsData as $cData) {
            $clients[] = Client::create($cData);
        }

        // 9. Create 20 Mock Tickets in various states
        $statuses = [
            'Nouveau',
            'Affecté',
            'Diagnostic en cours',
            'Diagnostic terminé',
            'En attente du client',
            'Réparation en cours',
            'Réparation terminée',
            'Validé',
            'Fermé'
        ];

        $priorities = ['Normale', 'Haute', 'Critique'];
        $interventions = ['Interne', 'Externe'];
        $categories = ['Ordinateur', 'Imprimante', 'Réseau', 'Électronique', 'Bureautique'];

        $faultDescriptions = [
            'Ordinateur' => "L'ordinateur surchauffe et s'éteint tout seul après 10 minutes d'utilisation.",
            'Imprimante' => "Bourrage papier systématique dans le bac 2 et traces d'encre noire sur la gauche des pages.",
            'Réseau' => "Le switch redémarre de manière intempestive et perd la configuration VLAN.",
            'Électronique' => "L'onduleur émet un bip continu et ne tient plus la charge en cas de coupure secteur.",
            'Bureautique' => "Le clavier numérique de la caisse enregistreuse ne répond plus du tout.",
        ];

        $visualStates = [
            'Excellent état, très propre.',
            'Rayures visibles sur le capot supérieur.',
            'Châssis légèrement fissuré sur le coin inférieur gauche.',
            "Traces d'usure normale, présence de poussière.",
            'Plasturgie abîmée, vis manquantes au dos.',
        ];

        for ($idx = 1; $idx <= 20; $idx++) {
            $status = $statuses[($idx - 1) % count($statuses)];
            $priority = $priorities[$idx % count($priorities)];
            $intervention = $interventions[$idx % count($interventions)];
            $client = $clients[($idx - 1) % count($clients)];
            
            // Generate sequence ticket & deposit numbers
            $depNo = 'DEP-' . date('Ym') . '-' . str_pad($idx, 4, '0', STR_PAD_LEFT);
            $tktNo = 'TKT-' . date('Ym') . '-' . str_pad($idx, 4, '0', STR_PAD_LEFT);
            
            $ticket = Ticket::create([
                'deposit_number' => $depNo,
                'ticket_number' => $tktNo,
                'client_id' => $client->id,
                'ads_id' => $ads->id,
                'current_status' => $status,
                'priority' => $priority,
                'intervention_type' => $intervention,
                'has_warranty' => ($idx % 5 === 0),
                'client_signature' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAACWAQMAAAC...',
                'ads_signature' => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAASwAAACWAQMAAAC...',
                'signature_date' => Carbon::now()->subDays(20 - $idx),
                'deposit_date' => Carbon::now()->subDays(20 - $idx),
            ]);

            // Add devices (1 or 2 per ticket)
            $deviceCount = ($idx % 3 === 0) ? 2 : 1;
            for ($dIdx = 0; $dIdx < $deviceCount; $dIdx++) {
                $category = $categories[($idx + $dIdx) % count($categories)];
                
                // Find random brand/model matching category
                $randomBrand = Brand::inRandomOrder()->first();
                $randomModel = DeviceModel::where('brand_id', $randomBrand->id)->first();
                $brandName = $randomBrand ? $randomBrand->name : 'Generique';
                $modelName = $randomModel ? $randomModel->name : 'Standard';

                TicketDevice::create([
                    'ticket_id' => $ticket->id,
                    'category' => $category,
                    'brand' => $brandName,
                    'model' => $modelName,
                    'product_type' => $category === 'Ordinateur' ? 'Ordinateur Portable' : 'Périphérique',
                    'serial_number' => 'SN-' . strtoupper(substr(md5(uniqid()), 0, 8)),
                    'purchase_date' => Carbon::now()->subYears(2)->addMonths($idx),
                    'bl_number' => 'BL-' . rand(10000, 99999),
                    'visual_state' => $visualStates[($idx + $dIdx) % count($visualStates)],
                    'defect_description' => $faultDescriptions[$category],
                ]);
            }

            // Add dynamic accessories
            $accCount = rand(1, 3);
            $selectedAccessories = Accessory::inRandomOrder()->limit($accCount)->get();
            foreach ($selectedAccessories as $selAcc) {
                TicketAccessory::create([
                    'ticket_id' => $ticket->id,
                    'accessory_name' => $selAcc->name,
                ]);
            }

            // Handle assignments and lifecycle progression
            StatusHistory::create([
                'ticket_id' => $ticket->id,
                'status_before' => null,
                'status_after' => 'Nouveau',
                'set_by' => $ads->id,
                'comment' => "Création initiale du ticket lors du dépôt de l'appareil.",
                'created_at' => Carbon::now()->subDays(20 - $idx),
            ]);

            ActivityLog::create([
                'user_id' => $ads->id,
                'action' => 'Création de Ticket',
                'description' => "L'ADS a créé le ticket n° {$tktNo}.",
                'ip_address' => '127.0.0.1',
                'user_agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'created_at' => Carbon::now()->subDays(20 - $idx),
            ]);

            // If status is past Nouveau
            if ($status !== 'Nouveau') {
                $tech = $techModels[($idx - 1) % count($techModels)];
                
                // Assignment
                Assignment::create([
                    'ticket_id' => $ticket->id,
                    'technician_id' => $tech->id,
                    'assigned_by' => $chef->id,
                    'assigned_at' => Carbon::now()->subDays(20 - $idx)->addHours(1),
                ]);

                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Nouveau',
                    'status_after' => 'Affecté',
                    'set_by' => $chef->id,
                    'comment' => "Affectation automatique / manuelle au technicien {$tech->user->name}.",
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(1),
                ]);

                ActivityLog::create([
                    'user_id' => $chef->id,
                    'action' => 'Affectation de Ticket',
                    'description' => "Le Chef a assigné le ticket n° {$tktNo} au technicien {$tech->user->name}.",
                    'ip_address' => '127.0.0.1',
                    'user_agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(1),
                ]);
            }

            // Progression logic based on state
            if (in_array($status, ['Diagnostic en cours', 'Diagnostic terminé', 'En attente du client', 'Réparation en cours', 'Réparation terminée', 'Validé', 'Fermé'])) {
                $tech = $techModels[($idx - 1) % count($techModels)];

                // Move to Diagnostic en cours
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Affecté',
                    'status_after' => 'Diagnostic en cours',
                    'set_by' => $tech->user_id,
                    'comment' => 'Prise en charge de la machine pour début du diagnostic.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(2),
                ]);
            }

            if (in_array($status, ['Diagnostic terminé', 'En attente du client', 'Réparation en cours', 'Réparation terminée', 'Validé', 'Fermé'])) {
                $tech = $techModels[($idx - 1) % count($techModels)];

                // Add diagnostic comment
                Comment::create([
                    'ticket_id' => $ticket->id,
                    'user_id' => $tech->user_id,
                    'content' => "Diagnostic complet effectué. Il s'avère que la panne vient de l'usure de certains composants internes. Remplacement nécessaire.",
                    'type' => 'diagnostic',
                    'is_internal' => true,
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(3),
                ]);

                // Transition to Diagnostic terminé
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Diagnostic en cours',
                    'status_after' => 'Diagnostic terminé',
                    'set_by' => $tech->user_id,
                    'comment' => 'Le diagnostic a été rédigé et soumis pour validation.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(3.5),
                ]);
            }

            if ($status === 'En attente du client') {
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Diagnostic terminé',
                    'status_after' => 'En attente du client',
                    'set_by' => $chef->id,
                    'comment' => 'Diagnostic validé par le Chef. Devis soumis et en attente du feu vert du client.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(4),
                ]);
            }

            if (in_array($status, ['Réparation en cours', 'Réparation terminée', 'Validé', 'Fermé'])) {
                $tech = $techModels[($idx - 1) % count($techModels)];

                // Move to Réparation en cours
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Diagnostic terminé',
                    'status_after' => 'Réparation en cours',
                    'set_by' => $chef->id,
                    'comment' => 'Lancement de la phase de réparation validée.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(5),
                ]);
            }

            if (in_array($status, ['Réparation terminée', 'Validé', 'Fermé'])) {
                $tech = $techModels[($idx - 1) % count($techModels)];

                // Add repair comment
                Comment::create([
                    'ticket_id' => $ticket->id,
                    'user_id' => $tech->user_id,
                    'content' => 'Composants défectueux dessoudés et remplacés par des neufs. Tests de charge effectués sur 2 heures. Le fonctionnement est maintenant stable.',
                    'type' => 'technical_report',
                    'is_internal' => true,
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(8),
                ]);

                // Transition to Réparation terminée
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Réparation en cours',
                    'status_after' => 'Réparation terminée',
                    'set_by' => $tech->user_id,
                    'comment' => 'Réparation finalisée avec succès.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(8.5),
                ]);
            }

            if (in_array($status, ['Validé', 'Fermé'])) {
                // Validate repair by Chef
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Réparation terminée',
                    'status_after' => 'Validé',
                    'set_by' => $chef->id,
                    'comment' => 'Vérification de la réparation effectuée par le Chef. Validée pour restitution.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(9),
                ]);
            }

            if ($status === 'Fermé') {
                // Close by ADS
                StatusHistory::create([
                    'ticket_id' => $ticket->id,
                    'status_before' => 'Validé',
                    'status_after' => 'Fermé',
                    'set_by' => $ads->id,
                    'comment' => 'Le client a récupéré son matériel réparé. Facture acquittée. Clôture définitive.',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(12),
                ]);

                ActivityLog::create([
                    'user_id' => $ads->id,
                    'action' => 'Clôture de Ticket',
                    'description' => "L'ADS a fermé le ticket n° {$tktNo}.",
                    'ip_address' => '127.0.0.1',
                    'user_agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                    'created_at' => Carbon::now()->subDays(20 - $idx)->addHours(12),
                ]);
            }
        }
    }
}
