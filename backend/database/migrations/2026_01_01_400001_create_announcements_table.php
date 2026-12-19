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
        Schema::create('announcements', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('title', 200);
            $table->string('category', 24);
            $table->text('content');
            $table->string('publisher', 150);
            $table->boolean('is_pinned')->default(false);
            $table->string('status', 16)->default('draft');
            $table->timestampTz('published_at')->nullable();
            $table->integer('view_count')->default(0);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
            $table->timestampTz('deleted_at')->nullable();

            $table->index('title', 'idx_announcements_title');
        });

        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_title_not_blank CHECK (char_length(btrim(title)) > 0)");
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_category CHECK (category IN ('open_notice', 'visit_notice', 'activity_notice', 'closure_notice', 'other_notice'))");
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_publisher_not_blank CHECK (char_length(btrim(publisher)) > 0)");
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_status CHECK (status IN ('draft', 'published', 'withdrawn'))");
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_published_at CHECK (status <> 'published' OR published_at IS NOT NULL)");
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_view_count_non_negative CHECK (view_count >= 0)");

        DB::statement("CREATE INDEX idx_announcements_public_list ON announcements (status, is_pinned DESC, published_at DESC) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_announcements_category_list ON announcements (category, status, published_at DESC) WHERE deleted_at IS NULL");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('announcements');
    }
};
