<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (! Schema::hasTable('equipments')) {
        Schema::create('equipments', function (Blueprint $table) {
            $table->id();
            $table->string('asset_code')->unique();
            $table->uuid('qr_token')->unique();
            $table->string('barcode')->nullable()->unique();
            $table->string('serial_number')->nullable()->index();
            $table->string('brand');
            $table->string('model')->nullable();
            $table->string('category');
            $table->date('purchase_date')->nullable();
            $table->date('warranty_end_date')->nullable();
            $table->string('warranty_status')->default('Hors garantie');
            $table->foreignId('client_id')->constrained()->restrictOnDelete();
            $table->string('location')->nullable();
            $table->string('current_status')->default('En service');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });
        }

        if (! Schema::hasTable('equipment_histories')) {
        Schema::create('equipment_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('equipment_id')->constrained()->cascadeOnDelete();
            $table->string('event');
            $table->text('description')->nullable();
            $table->json('metadata')->nullable();
            $table->foreignId('performed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('occurred_at')->useCurrent();
            $table->timestamps();
        });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('equipment_histories');
        Schema::dropIfExists('equipments');
    }
};
