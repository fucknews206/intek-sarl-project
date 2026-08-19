<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Companies
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('address')->nullable();
            $table->timestamps();
        });

        // 2. Clients
        Schema::create('clients', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('phone_primary');
            $table->string('phone_secondary')->nullable();
            $table->string('email')->nullable();
            $table->enum('type', ['particulier', 'entreprise']);
            $table->foreignId('company_id')->nullable()->constrained('companies')->onDelete('set null');
            $table->string('address')->nullable();
            $table->enum('city', ['Yaoundé', 'Douala']);
            $table->timestamps();
        });

        // 3. Brands
        Schema::create('brands', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->timestamps();
        });

        // 4. Models
        Schema::create('models', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->foreignId('brand_id')->constrained('brands')->onDelete('cascade');
            $table->timestamps();
        });

        // 5. Tickets
        Schema::create('tickets', function (Blueprint $table) {
            $table->id();
            $table->string('deposit_number')->unique();
            $table->string('ticket_number')->unique();
            $table->foreignId('client_id')->constrained('clients')->onDelete('restrict');
            $table->foreignId('ads_id')->constrained('users')->onDelete('restrict');
            $table->string('current_status')->default('Nouveau');
            $table->enum('priority', ['Normale', 'Haute', 'Critique'])->default('Normale');
            $table->enum('intervention_type', ['Interne', 'Externe'])->default('Interne');
            $table->boolean('has_warranty')->default(false);
            $table->mediumText('client_signature')->nullable(); // Store Base64 Canvas Signature
            $table->mediumText('ads_signature')->nullable();    // Store Base64 Canvas Signature
            $table->timestamp('signature_date')->nullable();
            $table->timestamp('deposit_date')->useCurrent();
            $table->timestamps();
            
            // Indexes for fast lookup
            $table->index('current_status');
            $table->index('ticket_number');
            $table->index('deposit_number');
        });

        // 6. Ticket Devices
        Schema::create('ticket_devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('tickets')->onDelete('cascade');
            $table->string('category'); // e.g., Ordinateur, Imprimante, Téléphone, Réseau
            $table->string('brand')->nullable();
            $table->string('model')->nullable();
            $table->string('product_type')->nullable(); // e.g., Laptop, Desktop, Laserjet
            $table->string('serial_number')->nullable();
            $table->date('purchase_date')->nullable();
            $table->string('bl_number')->nullable();
            $table->text('visual_state')->nullable();
            $table->text('defect_description');
            $table->timestamps();

            $table->index('serial_number');
            $table->index('brand');
            $table->index('model');
        });

        // 7. Accessories
        Schema::create('accessories', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->timestamps();
        });

        // 8. Ticket Accessories
        Schema::create('ticket_accessories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('tickets')->onDelete('cascade');
            $table->string('accessory_name');
            $table->timestamps();
        });

        // 9. Technicians
        Schema::create('technicians', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->timestamps();
        });

        // 10. Technician Skills (specialize in device categories)
        Schema::create('technician_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('technician_id')->constrained('technicians')->onDelete('cascade');
            $table->string('category'); // e.g., Ordinateur, Imprimante, etc.
            $table->timestamps();
        });

        // 11. Assignments
        Schema::create('assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('tickets')->onDelete('cascade');
            $table->foreignId('technician_id')->constrained('technicians')->onDelete('cascade');
            $table->foreignId('assigned_by')->constrained('users')->onDelete('cascade');
            $table->timestamp('assigned_at')->useCurrent();
            $table->timestamps();
        });

        // 12. Comments / Diagnostics / Technical Reports
        Schema::create('comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('tickets')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->text('content');
            $table->enum('type', ['diagnostic', 'technical_report', 'comment'])->default('comment');
            $table->boolean('is_internal')->default(true);
            $table->timestamps();
        });

        // 13. Attachments
        Schema::create('attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('tickets')->onDelete('cascade');
            $table->string('file_path');
            $table->string('file_name');
            $table->foreignId('uploaded_by')->constrained('users')->onDelete('cascade');
            $table->timestamps();
        });

        // 14. Status History
        Schema::create('status_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('tickets')->onDelete('cascade');
            $table->string('status_before')->nullable();
            $table->string('status_after');
            $table->foreignId('set_by')->constrained('users')->onDelete('cascade');
            $table->text('comment')->nullable();
            $table->timestamps();
        });

        // 15. Activity Logs
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->onDelete('set null');
            $table->string('action');
            $table->text('description')->nullable();
            $table->string('ip_address')->nullable();
            $table->string('user_agent')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
        Schema::dropIfExists('status_history');
        Schema::dropIfExists('attachments');
        Schema::dropIfExists('comments');
        Schema::dropIfExists('assignments');
        Schema::dropIfExists('technician_skills');
        Schema::dropIfExists('technicians');
        Schema::dropIfExists('ticket_accessories');
        Schema::dropIfExists('accessories');
        Schema::dropIfExists('ticket_devices');
        Schema::dropIfExists('tickets');
        Schema::dropIfExists('models');
        Schema::dropIfExists('brands');
        Schema::dropIfExists('clients');
        Schema::dropIfExists('companies');
    }
};
