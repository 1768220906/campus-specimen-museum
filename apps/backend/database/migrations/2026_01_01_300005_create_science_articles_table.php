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
        Schema::create('science_articles', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('category_id')
                ->constrained('science_article_categories')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('title', 200);
            $table->string('cover_image_path', 500)->nullable();
            $table->string('summary', 500)->nullable();
            $table->text('content');
            $table->string('author', 150);
            $table->string('status', 16)->default('draft');
            $table->boolean('is_pinned')->default(false);
            $table->timestampTz('published_at')->nullable();
            $table->integer('view_count')->default(0);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
            $table->timestampTz('deleted_at')->nullable();

            $table->index('title', 'idx_science_articles_title');
        });

        DB::statement("CREATE INDEX idx_science_articles_public_list ON science_articles (status, is_pinned DESC, published_at DESC) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_science_articles_category_list ON science_articles (category_id, status, is_pinned DESC, published_at DESC) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_science_articles_view_count ON science_articles (view_count DESC) WHERE status = 'published' AND deleted_at IS NULL");

        DB::statement("ALTER TABLE science_articles ADD CONSTRAINT chk_science_articles_title_not_blank CHECK (char_length(btrim(title)) > 0)");
        DB::statement("ALTER TABLE science_articles ADD CONSTRAINT chk_science_articles_author_not_blank CHECK (char_length(btrim(author)) > 0)");
        DB::statement("ALTER TABLE science_articles ADD CONSTRAINT chk_science_articles_status CHECK (status IN ('draft', 'published', 'offline'))");
        DB::statement("ALTER TABLE science_articles ADD CONSTRAINT chk_science_articles_published_at_required CHECK (status <> 'published' OR published_at IS NOT NULL)");
        DB::statement("ALTER TABLE science_articles ADD CONSTRAINT chk_science_articles_view_count_non_negative CHECK (view_count >= 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('science_articles');
    }
};
