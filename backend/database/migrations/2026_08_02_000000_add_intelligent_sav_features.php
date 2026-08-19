<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->timestamp('sla_due_at')->nullable()->index()->after('deposit_date');
            $table->timestamp('resolved_at')->nullable()->after('sla_due_at');
            $table->timestamp('sla_escalated_at')->nullable()->after('resolved_at');
        });
        Schema::table('technicians', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->index();
        });
        Schema::table('comments', function (Blueprint $table) {
            $table->timestamp('edited_at')->nullable();
        });
        Schema::create('comment_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('comment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('edited_by')->constrained('users')->cascadeOnDelete();
            $table->text('content');
            $table->timestamps();
        });
        Schema::create('ticket_notification_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sent_by')->nullable()->constrained('users')->nullOnDelete();
            $table->enum('channel', ['email', 'sms', 'voice', 'sound', 'reminder']);
            $table->string('recipient')->nullable();
            $table->text('message');
            $table->timestamp('sent_at')->useCurrent();
            $table->timestamps();
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('ticket_notification_logs');
        Schema::dropIfExists('comment_revisions');
        Schema::table('comments', fn (Blueprint $table) => $table->dropColumn('edited_at'));
        Schema::table('technicians', fn (Blueprint $table) => $table->dropColumn('is_active'));
        Schema::table('tickets', fn (Blueprint $table) => $table->dropColumn(['sla_due_at', 'resolved_at', 'sla_escalated_at']));
    }
};
