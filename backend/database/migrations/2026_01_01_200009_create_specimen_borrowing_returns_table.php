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
        Schema::create('specimen_borrowing_returns', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('borrowing_id')
                ->constrained('specimen_borrowings')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->integer('good_quantity')->default(0);
            $table->integer('damaged_quantity')->default(0);
            $table->integer('lost_quantity')->default(0);
            $table->timestampTz('returned_at');
            $table->foreignId('accepted_by')
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->text('anomaly_note')->nullable();
            $table->timestampTz('created_at')->useCurrent();
        });

        DB::statement("CREATE INDEX idx_borrowing_returns_borrowing_time ON specimen_borrowing_returns (borrowing_id, returned_at DESC)");
        DB::statement("CREATE INDEX idx_borrowing_returns_time ON specimen_borrowing_returns (returned_at DESC)");
        DB::statement("CREATE INDEX idx_borrowing_returns_acceptor ON specimen_borrowing_returns (accepted_by, returned_at DESC)");

        DB::statement("ALTER TABLE specimen_borrowing_returns ADD CONSTRAINT chk_borrowing_returns_quantities_non_negative CHECK (good_quantity >= 0 AND damaged_quantity >= 0 AND lost_quantity >= 0)");
        DB::statement("ALTER TABLE specimen_borrowing_returns ADD CONSTRAINT chk_borrowing_returns_total_positive CHECK (good_quantity + damaged_quantity + lost_quantity > 0)");
        DB::statement("ALTER TABLE specimen_borrowing_returns ADD CONSTRAINT chk_borrowing_returns_anomaly_note CHECK (
            (damaged_quantity = 0 AND lost_quantity = 0)
            OR (anomaly_note IS NOT NULL AND char_length(btrim(anomaly_note)) > 0)
        )");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_borrowing_returns');
    }
};
