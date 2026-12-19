<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('operation_logs', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('admin_user_id')
                ->nullable()
                ->constrained('admin_users')
                ->nullOnDelete()
                ->noActionOnUpdate();
            $table->string('actor_account', 64);
            $table->string('actor_name', 50)->nullable();
            $table->string('actor_roles', 255)->nullable();
            $table->string('event_type', 24);
            $table->string('module', 50);
            $table->string('action', 50);
            $table->string('target_type', 64)->nullable();
            $table->bigInteger('target_id')->nullable();
            $table->string('summary', 255);
            $table->jsonb('detail')->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->timestampTz('created_at')->useCurrent();
        });

        DB::statement("ALTER TABLE operation_logs ADD COLUMN ip_address INET NULL");

        DB::statement("ALTER TABLE operation_logs ADD CONSTRAINT chk_operation_logs_event_type CHECK (event_type IN ('login_success', 'login_failed', 'logout', 'business_operation'))");
        DB::statement("ALTER TABLE operation_logs ADD CONSTRAINT chk_operation_logs_admin_user_required CHECK (event_type = 'login_failed' OR admin_user_id IS NOT NULL)");
        DB::statement("ALTER TABLE operation_logs ADD CONSTRAINT chk_operation_logs_actor_account_not_blank CHECK (char_length(btrim(actor_account)) > 0)");
        DB::statement("ALTER TABLE operation_logs ADD CONSTRAINT chk_operation_logs_module_not_blank CHECK (char_length(btrim(module)) > 0)");
        DB::statement("ALTER TABLE operation_logs ADD CONSTRAINT chk_operation_logs_action_not_blank CHECK (char_length(btrim(action)) > 0)");
        DB::statement("ALTER TABLE operation_logs ADD CONSTRAINT chk_operation_logs_summary_not_blank CHECK (char_length(btrim(summary)) > 0)");

        DB::statement("CREATE INDEX idx_operation_logs_created_at ON operation_logs (created_at DESC)");
        DB::statement("CREATE INDEX idx_operation_logs_admin_time ON operation_logs (admin_user_id, created_at DESC)");
        DB::statement("CREATE INDEX idx_operation_logs_event_time ON operation_logs (event_type, created_at DESC)");
        DB::statement("CREATE INDEX idx_operation_logs_module_action_time ON operation_logs (module, action, created_at DESC)");
        DB::statement("CREATE INDEX idx_operation_logs_target ON operation_logs (target_type, target_id)");
        DB::statement("CREATE INDEX idx_operation_logs_actor_account ON operation_logs (actor_account)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('operation_logs');
    }
};
