<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use App\Services\AccountabilityService;

class AccountabilityCheckCommand extends Command
{
    protected $signature = 'accountability:check';

    protected $description = 'Exécute l’analyse automatique de responsabilisation sur tous les tickets ouverts';

    public function handle(AccountabilityService $service): int
    {
        $this->info('Lancement de l’inspection Accountability Engine...');
        $summary = $service->inspectAllTickets();

        $this->info("Analyse terminée sur {$summary['analyzed']} tickets.");
        $this->line("Rappels envoyés : {$summary['reminders_sent']}");
        $this->line("Escalades Chef de Service : {$summary['escalated_to_chef']}");
        $this->line("Escalades Administrateur : {$summary['escalated_to_admin']}");
        $this->line("Priorités augmentées : {$summary['priority_increased']}");

        return Command::SUCCESS;
    }
}
