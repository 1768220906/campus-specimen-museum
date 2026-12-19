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
        Schema::create('science_article_favorites', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('user_id')
                ->constrained('users')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('science_article_id')
                ->constrained('science_articles')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('created_at')->useCurrent();

            $table->unique(['user_id', 'science_article_id'], 'uq_science_article_favorites_pair');
            $table->index('science_article_id', 'idx_article_favorites_article');
        });

        DB::statement("CREATE INDEX idx_article_favorites_user_time ON science_article_favorites (user_id, created_at DESC)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('science_article_favorites');
    }
};
