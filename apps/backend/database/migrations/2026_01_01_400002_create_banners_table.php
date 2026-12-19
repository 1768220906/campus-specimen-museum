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
        Schema::create('banners', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('title', 120);
            $table->string('image_path', 500);
            $table->string('target_type', 16)->default('none');
            $table->foreignId('announcement_id')
                ->nullable()
                ->constrained('announcements')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('activity_id')
                ->nullable()
                ->constrained('activities')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('science_article_id')
                ->nullable()
                ->constrained('science_articles')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('specimen_id')
                ->nullable()
                ->constrained('specimens')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_enabled')->default(true);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
            $table->timestampTz('deleted_at')->nullable();

            $table->index('announcement_id', 'idx_banners_announcement');
            $table->index('activity_id', 'idx_banners_activity');
            $table->index('science_article_id', 'idx_banners_article');
            $table->index('specimen_id', 'idx_banners_specimen');
        });

        DB::statement("ALTER TABLE banners ADD CONSTRAINT chk_banners_title_not_blank CHECK (char_length(btrim(title)) > 0)");
        DB::statement("ALTER TABLE banners ADD CONSTRAINT chk_banners_image_path_not_blank CHECK (char_length(btrim(image_path)) > 0)");
        DB::statement("ALTER TABLE banners ADD CONSTRAINT chk_banners_target_type CHECK (target_type IN ('none', 'announcement', 'activity', 'article', 'specimen'))");
        DB::statement("ALTER TABLE banners ADD CONSTRAINT chk_banners_target_consistency CHECK (
            (
                target_type = 'none'
                AND announcement_id IS NULL
                AND activity_id IS NULL
                AND science_article_id IS NULL
                AND specimen_id IS NULL
            )
            OR (
                target_type = 'announcement'
                AND announcement_id IS NOT NULL
                AND activity_id IS NULL
                AND science_article_id IS NULL
                AND specimen_id IS NULL
            )
            OR (
                target_type = 'activity'
                AND announcement_id IS NULL
                AND activity_id IS NOT NULL
                AND science_article_id IS NULL
                AND specimen_id IS NULL
            )
            OR (
                target_type = 'article'
                AND announcement_id IS NULL
                AND activity_id IS NULL
                AND science_article_id IS NOT NULL
                AND specimen_id IS NULL
            )
            OR (
                target_type = 'specimen'
                AND announcement_id IS NULL
                AND activity_id IS NULL
                AND science_article_id IS NULL
                AND specimen_id IS NOT NULL
            )
        )");
        DB::statement("ALTER TABLE banners ADD CONSTRAINT chk_banners_sort_order_non_negative CHECK (sort_order >= 0)");

        DB::statement("CREATE INDEX idx_banners_enabled_sort ON banners (is_enabled, sort_order) WHERE deleted_at IS NULL");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('banners');
    }
};
