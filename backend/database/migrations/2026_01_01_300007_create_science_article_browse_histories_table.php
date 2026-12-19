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
        Schema::create('science_article_browse_histories', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('user_id')
                ->constrained('users')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('science_article_id')
                ->constrained('science_articles')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('last_viewed_at')->useCurrent();
            $table->integer('view_count')->default(1);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique(['user_id', 'science_article_id'], 'uq_article_browse_user_article');
            $table->index('science_article_id', 'idx_article_browse_article');
        });

        DB::statement("CREATE INDEX idx_article_browse_user_time ON science_article_browse_histories (user_id, last_viewed_at DESC)");
        DB::statement("ALTER TABLE science_article_browse_histories ADD CONSTRAINT chk_article_browse_histories_view_count_positive CHECK (view_count >= 1)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('science_article_browse_histories');
    }
};
