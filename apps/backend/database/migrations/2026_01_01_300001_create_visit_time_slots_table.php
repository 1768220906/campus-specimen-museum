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
        Schema::create('visit_time_slots', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('name', 50);
            $table->time('start_time');
            $table->time('end_time');
            $table->integer('capacity');
            $table->string('description', 255)->nullable();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_enabled')->default(true);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->index(['is_enabled', 'sort_order'], 'idx_visit_time_slots_enabled_sort');
        });

        DB::statement("ALTER TABLE visit_time_slots ADD CONSTRAINT chk_visit_time_slots_name_not_blank CHECK (char_length(btrim(name)) > 0)");
        DB::statement("ALTER TABLE visit_time_slots ADD CONSTRAINT chk_visit_time_slots_time_order CHECK (start_time < end_time)");
        DB::statement("ALTER TABLE visit_time_slots ADD CONSTRAINT chk_visit_time_slots_capacity_positive CHECK (capacity > 0)");
        DB::statement("ALTER TABLE visit_time_slots ADD CONSTRAINT chk_visit_time_slots_sort_order_non_negative CHECK (sort_order >= 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('visit_time_slots');
    }
};
