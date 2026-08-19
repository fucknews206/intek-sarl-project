<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('workflow_stages', function (Blueprint $table) {
            $table->id(); $table->string('workflow', 80)->default('sav'); $table->string('code', 80);
            $table->string('name'); $table->unsignedSmallInteger('position'); $table->string('owner_role')->nullable();
            $table->string('required_action'); $table->json('completion_rules')->nullable(); $table->unsignedInteger('due_hours')->default(24);
            $table->boolean('is_terminal')->default(false); $table->timestamps(); $table->unique(['workflow', 'code']);
        });
        Schema::create('workflow_rules', function (Blueprint $table) {
            $table->id(); $table->foreignId('from_stage_id')->constrained('workflow_stages')->cascadeOnDelete();
            $table->foreignId('to_stage_id')->constrained('workflow_stages')->cascadeOnDelete(); $table->string('action');
            $table->string('required_permission')->nullable(); $table->json('conditions')->nullable(); $table->timestamps();
            $table->unique(['from_stage_id', 'action']);
        });
        Schema::create('ticket_workflows', function (Blueprint $table) {
            $table->id(); $table->foreignId('ticket_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignId('current_stage_id')->constrained('workflow_stages')->restrictOnDelete();
            $table->foreignId('current_owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('previous_owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('due_at')->nullable(); $table->unsignedTinyInteger('completion_percentage')->default(0); $table->timestamps();
        });
        Schema::create('workflow_tasks', function (Blueprint $table) {
            $table->id(); $table->foreignId('ticket_workflow_id')->constrained()->cascadeOnDelete();
            $table->foreignId('stage_id')->constrained('workflow_stages')->restrictOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete(); $table->string('title');
            $table->string('status')->default('Ouverte'); $table->timestamp('due_at')->nullable(); $table->timestamp('completed_at')->nullable();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete(); $table->text('completion_comment')->nullable(); $table->timestamps();
        });
        Schema::create('workflow_logs', function (Blueprint $table) {
            $table->id(); $table->foreignId('ticket_workflow_id')->constrained()->cascadeOnDelete();
            $table->foreignId('from_stage_id')->nullable()->constrained('workflow_stages')->nullOnDelete();
            $table->foreignId('to_stage_id')->nullable()->constrained('workflow_stages')->nullOnDelete();
            $table->foreignId('previous_owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('new_owner_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('acted_by')->nullable()->constrained('users')->nullOnDelete(); $table->text('comment')->nullable();
            $table->timestamp('occurred_at')->useCurrent(); $table->timestamps();
        });

        $stages = [
            ['NEW', 'Nouveau', 1, 'ADS', 'Créer le ticket', 2, false], ['ASSIGNMENT', 'Affectation', 2, 'Chef de Service', 'Affecter un technicien', 8, false],
            ['DIAGNOSIS', 'Diagnostic', 3, 'Technicien', 'Compléter le diagnostic', 24, false], ['DIAGNOSIS_VALIDATION', 'Validation diagnostic', 4, 'Chef de Service', 'Valider le diagnostic', 8, false],
            ['REPAIR', 'Réparation', 5, 'Technicien', 'Compléter la réparation', 48, false], ['FINAL_VALIDATION', 'Validation finale', 6, 'Chef de Service', 'Valider la réparation', 8, false],
            ['CUSTOMER_CONTACT', 'Contact client', 7, 'ADS', 'Contacter le client', 24, false], ['CLOSED', 'Fermé', 8, null, 'Ticket clôturé', 0, true],
        ];
        foreach ($stages as [$code, $name, $position, $role, $action, $hours, $terminal]) DB::table('workflow_stages')->insert(['workflow'=>'sav','code'=>$code,'name'=>$name,'position'=>$position,'owner_role'=>$role,'required_action'=>$action,'completion_rules'=>json_encode([]),'due_hours'=>$hours,'is_terminal'=>$terminal,'created_at'=>now(),'updated_at'=>now()]);
        $ids = DB::table('workflow_stages')->where('workflow', 'sav')->pluck('id', 'code');
        $rules = [['NEW','ASSIGNMENT','create','create_tickets'],['ASSIGNMENT','DIAGNOSIS','assign','assign_tickets'],['DIAGNOSIS','DIAGNOSIS_VALIDATION','submit_diagnosis','perform_diagnostics'],['DIAGNOSIS_VALIDATION','REPAIR','approve','validate_diagnostics'],['DIAGNOSIS_VALIDATION','DIAGNOSIS','return','validate_diagnostics'],['REPAIR','FINAL_VALIDATION','submit_repair','perform_repairs'],['FINAL_VALIDATION','CUSTOMER_CONTACT','approve','validate_repairs'],['CUSTOMER_CONTACT','CLOSED','complete_contact','close_tickets']];
        foreach ($rules as [$from,$to,$action,$permission]) DB::table('workflow_rules')->insert(['from_stage_id'=>$ids[$from],'to_stage_id'=>$ids[$to],'action'=>$action,'required_permission'=>$permission,'created_at'=>now(),'updated_at'=>now()]);
    }
    public function down(): void { Schema::dropIfExists('workflow_logs'); Schema::dropIfExists('workflow_tasks'); Schema::dropIfExists('ticket_workflows'); Schema::dropIfExists('workflow_rules'); Schema::dropIfExists('workflow_stages'); }
};
