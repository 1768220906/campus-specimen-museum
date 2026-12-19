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
        Schema::create('specimen_inventory_logs', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('operation_no', 40);
            $table->foreignId('specimen_id')
                ->constrained('specimens')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('balance_type', 24);
            $table->string('change_type', 32);
            $table->integer('quantity_delta');
            $table->integer('before_quantity');
            $table->integer('after_quantity');
            $table->text('reason');
            $table->foreignId('operator_id')
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('borrowing_id')
                ->nullable()
                ->constrained('specimen_borrowings')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('borrowing_lend_id')
                ->nullable()
                ->constrained('specimen_borrowing_lends')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('borrowing_return_id')
                ->nullable()
                ->constrained('specimen_borrowing_returns')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('anomaly_id')
                ->nullable()
                ->constrained('specimen_inventory_anomalies')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('created_at')->useCurrent();

            $table->unique(['operation_no', 'balance_type'], 'uq_inventory_logs_operation_balance');
            $table->index('operation_no', 'idx_inventory_logs_operation');
            $table->index('balance_type', 'idx_inventory_logs_balance');
            $table->index('borrowing_id', 'idx_inventory_logs_borrowing');
            $table->index('borrowing_lend_id', 'idx_inventory_logs_lend');
            $table->index('borrowing_return_id', 'idx_inventory_logs_return');
            $table->index('anomaly_id', 'idx_inventory_logs_anomaly');
        });

        DB::statement("CREATE INDEX idx_inventory_logs_specimen_time ON specimen_inventory_logs (specimen_id, created_at DESC)");
        DB::statement("CREATE INDEX idx_inventory_logs_change_time ON specimen_inventory_logs (change_type, created_at DESC)");
        DB::statement("CREATE INDEX idx_inventory_logs_operator_time ON specimen_inventory_logs (operator_id, created_at DESC)");

        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_operation_no_not_blank CHECK (char_length(btrim(operation_no)) > 0)");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_reason_not_blank CHECK (char_length(btrim(reason)) > 0)");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_balance_type CHECK (balance_type IN ('total', 'available', 'borrowed', 'abnormal_pending'))");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_change_type CHECK (change_type IN ('inbound', 'adjust_increase', 'adjust_decrease', 'transfer_to_abnormal', 'borrow_out', 'return_good', 'return_damaged', 'return_lost', 'repair_completed', 'scrap_writeoff'))");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_delta_non_zero CHECK (quantity_delta <> 0)");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_before_quantity_non_negative CHECK (before_quantity >= 0)");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_after_quantity_non_negative CHECK (after_quantity >= 0)");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_balance_equation CHECK (after_quantity = before_quantity + quantity_delta)");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_type_balance_direction CHECK (
            (change_type IN ('inbound', 'adjust_increase') AND balance_type IN ('total', 'available') AND quantity_delta > 0)
            OR (change_type = 'adjust_decrease' AND balance_type IN ('total', 'available') AND quantity_delta < 0)
            OR (
                change_type = 'transfer_to_abnormal'
                AND (
                    (balance_type = 'available' AND quantity_delta < 0)
                    OR (balance_type = 'abnormal_pending' AND quantity_delta > 0)
                )
            )
            OR (
                change_type = 'borrow_out'
                AND (
                    (balance_type = 'available' AND quantity_delta < 0)
                    OR (balance_type = 'borrowed' AND quantity_delta > 0)
                )
            )
            OR (
                change_type = 'return_good'
                AND (
                    (balance_type = 'borrowed' AND quantity_delta < 0)
                    OR (balance_type = 'available' AND quantity_delta > 0)
                )
            )
            OR (
                change_type = 'return_damaged'
                AND (
                    (balance_type = 'borrowed' AND quantity_delta < 0)
                    OR (balance_type = 'abnormal_pending' AND quantity_delta > 0)
                )
            )
            OR (
                change_type = 'return_lost'
                AND (
                    (balance_type = 'borrowed' AND quantity_delta < 0)
                    OR (balance_type = 'total' AND quantity_delta < 0)
                )
            )
            OR (
                change_type = 'repair_completed'
                AND (
                    (balance_type = 'abnormal_pending' AND quantity_delta < 0)
                    OR (balance_type = 'available' AND quantity_delta > 0)
                )
            )
            OR (
                change_type = 'scrap_writeoff'
                AND (
                    (balance_type = 'abnormal_pending' AND quantity_delta < 0)
                    OR (balance_type = 'total' AND quantity_delta < 0)
                )
            )
        )");
        DB::statement("ALTER TABLE specimen_inventory_logs ADD CONSTRAINT chk_specimen_inventory_logs_business_references CHECK (
            (
                change_type IN ('inbound', 'adjust_increase', 'adjust_decrease')
                AND borrowing_id IS NULL
                AND borrowing_lend_id IS NULL
                AND borrowing_return_id IS NULL
                AND anomaly_id IS NULL
            )
            OR (
                change_type = 'borrow_out'
                AND borrowing_id IS NOT NULL
                AND borrowing_lend_id IS NOT NULL
                AND borrowing_return_id IS NULL
                AND anomaly_id IS NULL
            )
            OR (
                change_type = 'return_good'
                AND borrowing_id IS NOT NULL
                AND borrowing_return_id IS NOT NULL
                AND borrowing_lend_id IS NULL
                AND anomaly_id IS NULL
            )
            OR (
                change_type IN ('return_damaged', 'return_lost')
                AND borrowing_id IS NOT NULL
                AND borrowing_return_id IS NOT NULL
                AND borrowing_lend_id IS NULL
                AND anomaly_id IS NOT NULL
            )
            OR (
                change_type IN ('transfer_to_abnormal', 'repair_completed', 'scrap_writeoff')
                AND anomaly_id IS NOT NULL
                AND borrowing_id IS NULL
                AND borrowing_lend_id IS NULL
                AND borrowing_return_id IS NULL
            )
        )");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_inventory_logs');
    }
};
