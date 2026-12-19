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
        Schema::create('specimen_inventory_anomalies', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('anomaly_no', 32);
            $table->foreignId('specimen_id')
                ->constrained('specimens')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('borrowing_id')
                ->nullable()
                ->constrained('specimen_borrowings')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('borrowing_return_id')
                ->nullable()
                ->constrained('specimen_borrowing_returns')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('source_type', 24);
            $table->string('anomaly_type', 16);
            $table->string('status', 24);
            $table->integer('quantity');
            $table->text('reason');
            $table->foreignId('created_by')
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('created_at')->useCurrent();
            $table->foreignId('processed_by')
                ->nullable()
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('processed_at')->nullable();
            $table->text('processing_note')->nullable();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('anomaly_no', 'uq_specimen_inventory_anomalies_no');
            $table->index(['specimen_id', 'status'], 'idx_inventory_anomalies_specimen_status');
            $table->index(['anomaly_type', 'status'], 'idx_inventory_anomalies_type_status');
            $table->index('borrowing_id', 'idx_inventory_anomalies_borrowing');
            $table->index('borrowing_return_id', 'idx_inventory_anomalies_return');
        });

        DB::statement("CREATE INDEX idx_inventory_anomalies_created_at ON specimen_inventory_anomalies (created_at DESC)");

        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_no_not_blank CHECK (char_length(btrim(anomaly_no)) > 0)");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_reason_not_blank CHECK (char_length(btrim(reason)) > 0)");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_source_type CHECK (source_type IN ('borrow_return', 'inventory_adjustment'))");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_anomaly_type CHECK (anomaly_type IN ('damaged', 'lost'))");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_status CHECK (status IN ('pending_repair', 'repaired', 'scrapped', 'registered'))");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_quantity_positive CHECK (quantity > 0)");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_type_status_combo CHECK (
            (anomaly_type = 'damaged' AND status IN ('pending_repair', 'repaired', 'scrapped'))
            OR (anomaly_type = 'lost' AND status = 'registered')
        )");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_processing_consistency CHECK (
            (
                status IN ('pending_repair', 'registered')
                AND processed_by IS NULL
                AND processed_at IS NULL
                AND processing_note IS NULL
            )
            OR (
                status IN ('repaired', 'scrapped')
                AND processed_by IS NOT NULL
                AND processed_at IS NOT NULL
                AND processing_note IS NOT NULL
                AND char_length(btrim(processing_note)) > 0
            )
        )");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_source_reference CHECK (
            (source_type = 'borrow_return' AND borrowing_id IS NOT NULL AND borrowing_return_id IS NOT NULL)
            OR (source_type = 'inventory_adjustment' AND borrowing_id IS NULL AND borrowing_return_id IS NULL)
        )");
        DB::statement("ALTER TABLE specimen_inventory_anomalies ADD CONSTRAINT chk_specimen_inventory_anomalies_lost_source CHECK (anomaly_type <> 'lost' OR source_type = 'borrow_return')");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_inventory_anomalies');
    }
};
