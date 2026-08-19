<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('tickets', function (Blueprint $table) {
            $table->text('waiting_reason')->nullable()->after('client_notified_at');
            $table->timestamp('waiting_at')->nullable()->after('waiting_reason');
            $table->foreignId('waiting_by')->nullable()->after('waiting_at')->constrained('users')->nullOnDelete();
        });
        Schema::table('ticket_notification_logs', function (Blueprint $table) {
            $table->string('status')->default('pending')->after('channel');
            $table->string('provider_message_id')->nullable()->after('recipient');
            $table->text('error_message')->nullable()->after('message');
            $table->timestamp('delivered_at')->nullable()->after('sent_at');
            $table->timestamp('seen_at')->nullable()->after('delivered_at');
            $table->foreignId('seen_by')->nullable()->after('seen_at')->constrained('users')->nullOnDelete();
            $table->foreignId('recipient_user_id')->nullable()->after('recipient')->constrained('users')->nullOnDelete();
            $table->string('kind')->default('client_communication')->after('status');
        });
    }
    public function down(): void
    {
        Schema::table('ticket_notification_logs', fn (Blueprint $table) => $table->dropConstrainedForeignId('recipient_user_id')->dropConstrainedForeignId('seen_by')->dropColumn(['status','provider_message_id','error_message','delivered_at','seen_at','kind']));
        Schema::table('tickets', fn (Blueprint $table) => $table->dropConstrainedForeignId('waiting_by')->dropColumn(['waiting_reason','waiting_at']));
    }
};
