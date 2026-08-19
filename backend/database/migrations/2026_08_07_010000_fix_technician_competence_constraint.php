<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Older local databases used a stale CHECK (... IN ('Junior','Expert')).
        // Rebuild the SQLite column as a normal string; request validation remains
        // the authoritative allowed-value rule.
        Schema::table('technicians', function (Blueprint $table) {
            $table->string('competence_level')->default('Junior')->change();
        });
    }
    public function down(): void
    {
        Schema::table('technicians', function (Blueprint $table) {
            $table->string('competence_level')->default('Junior')->change();
        });
    }
};
