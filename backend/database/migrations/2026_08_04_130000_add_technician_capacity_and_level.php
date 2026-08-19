<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::table('technicians', function (Blueprint $table) {
            $table->enum('competence_level', ['Junior', 'Intermédiaire', 'Senior'])->default('Junior')->after('is_active');
            $table->unsignedTinyInteger('max_active_tickets')->default(5)->after('competence_level');
        });
    }
    public function down(): void { Schema::table('technicians', fn (Blueprint $table) => $table->dropColumn(['competence_level', 'max_active_tickets'])); }
};
