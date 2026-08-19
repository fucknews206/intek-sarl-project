<?php

namespace App\Console\Commands;

use App\Services\AccountabilityService;
use Illuminate\Console\Command;

class RunAccountabilityEngine extends Command
{
    protected $signature = 'sav:accountability';
    protected $description = 'Analyse les SLA et déclenche les rappels et escalades nécessaires';

    public function handle(AccountabilityService $engine): int
    {
        $result = $engine->run();
        $this->info("{$result['analyzed']} tickets analysés, {$result['reminded']} rappels, {$result['escalated']} escalades.");
        return self::SUCCESS;
    }
}
