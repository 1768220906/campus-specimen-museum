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
        Schema::create('specimen_favorites', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('user_id')
                ->constrained('users')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('specimen_id')
                ->constrained('specimens')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('created_at')->useCurrent();

            $table->unique(['user_id', 'specimen_id'], 'uq_specimen_favorites_pair');
            $table->index('specimen_id', 'idx_specimen_favorites_specimen');
        });

        DB::statement("CREATE INDEX idx_specimen_favorites_user_time ON specimen_favorites (user_id, created_at DESC)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_favorites');
    }
};
