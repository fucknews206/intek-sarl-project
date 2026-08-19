<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('ticket_notification_logs', function (Blueprint $table) {
            if (!Schema::hasColumn('ticket_notification_logs', 'subject')) {
                $table->string('subject')->nullable()->after('recipient');
            }
            if (!Schema::hasColumn('ticket_notification_logs', 'provider')) {
                $table->string('provider')->nullable()->after('provider_message_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('ticket_notification_logs', function (Blueprint $table) {
            if (Schema::hasColumn('ticket_notification_logs', 'subject')) {
                $table->dropColumn('subject');
            }
            if (Schema::hasColumn('ticket_notification_logs', 'provider')) {
                $table->dropColumn('provider');
            }
        });
    }
};
