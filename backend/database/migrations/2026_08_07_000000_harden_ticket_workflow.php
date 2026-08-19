<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->timestamp('assigned_at')->nullable()->after('sla_due_at');
            $table->timestamp('accepted_at')->nullable()->after('assigned_at');
            $table->timestamp('client_notified_at')->nullable()->after('resolved_at');
        });
        Schema::create('ticket_status_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->foreignId('requested_by')->constrained('users')->cascadeOnDelete();
            $table->string('requested_status');
            $table->text('reason');
            $table->string('state')->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_comment')->nullable();
            $table->timestamps();
            $table->index(['ticket_id', 'state']);
        });
        // One-time normalization of the previous granular workflow. The official
        // status is now the single source of truth; technical detail remains in history.
        foreach ([
            'Nouveau' => 'NOUVEAU', 'Créé' => 'NOUVEAU', 'Assigné' => 'EN COURS', 'Affecté' => 'EN COURS', 'Accepté' => 'EN COURS',
            'Diagnostic' => 'EN COURS', 'Diagnostic en cours' => 'EN COURS', 'Diagnostic terminé' => 'EN COURS',
            'Réparation' => 'EN COURS', 'Réparation en cours' => 'EN COURS', 'Contrôle qualité' => 'EN COURS',
            'En attente du client' => 'EN ATTENTE', 'Réparation terminée' => 'RÉSOLU', 'Validé' => 'RÉSOLU',
            'ADS informé' => 'RÉSOLU', 'Client informé' => 'RÉSOLU', 'Clôturé' => 'FERMÉ', 'Fermé' => 'FERMÉ',
        ] as $legacy => $official) DB::table('tickets')->where('current_status', $legacy)->update(['current_status' => $official]);
    }

    public function down(): void
    {
        Schema::dropIfExists('ticket_status_requests');
        Schema::table('tickets', fn (Blueprint $table) => $table->dropColumn(['assigned_at', 'accepted_at', 'client_notified_at']));
    }
};
