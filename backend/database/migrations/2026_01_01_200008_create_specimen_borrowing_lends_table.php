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
        Schema::create('specimen_borrowing_lends', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('borrowing_id')
                ->constrained('specimen_borrowings')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->integer('actual_quantity');
            $table->timestampTz('lent_at');
            $table->foreignId('handled_by')
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->text('remark')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->unique('borrowing_id', 'uq_specimen_borrowing_lends_borrowing');
        });

        DB::statement("CREATE INDEX idx_specimen_borrowing_lends_time ON specimen_borrowing_lends (lent_at DESC)");
        DB::statement("CREATE INDEX idx_specimen_borrowing_lends_handler ON specimen_borrowing_lends (handled_by, lent_at DESC)");

        DB::statement("ALTER TABLE specimen_borrowing_lends ADD CONSTRAINT chk_specimen_borrowing_lends_actual_quantity_positive CHECK (actual_quantity > 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_borrowing_lends');
    }
};
