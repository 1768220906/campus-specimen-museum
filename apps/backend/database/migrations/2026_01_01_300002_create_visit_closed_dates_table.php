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
        Schema::create('visit_closed_dates', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->date('closed_date');
            $table->string('reason', 255);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
            $table->timestampTz('deleted_at')->nullable();
        });

        DB::statement("CREATE UNIQUE INDEX uq_visit_closed_dates_active_date ON visit_closed_dates (closed_date) WHERE deleted_at IS NULL");
        DB::statement("ALTER TABLE visit_closed_dates ADD CONSTRAINT chk_visit_closed_dates_reason_not_blank CHECK (char_length(btrim(reason)) > 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('visit_closed_dates');
    }
};
