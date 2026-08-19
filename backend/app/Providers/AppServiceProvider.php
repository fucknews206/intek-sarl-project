<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use App\Events\WorkflowTransitioned;
use App\Listeners\RecordWorkflowTransition;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(\App\Repositories\WorkflowRepository::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        \Illuminate\Support\Facades\Gate::policy(\App\Models\TicketWorkflow::class, \App\Policies\TicketWorkflowPolicy::class);
        \Illuminate\Support\Facades\Event::listen(WorkflowTransitioned::class, RecordWorkflowTransition::class);
    }
}
