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
        Schema::create('activities', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('title', 150);
            $table->string('category', 20);
            $table->string('cover_image_path', 500)->nullable();
            $table->text('intro')->nullable();
            $table->text('notice')->nullable();
            $table->timestampTz('start_at');
            $table->timestampTz('end_at');
            $table->string('location', 255);
            $table->timestampTz('registration_start_at');
            $table->timestampTz('registration_end_at');
            $table->integer('capacity');
            $table->boolean('requires_review')->default(true);
            $table->string('speaker', 150)->nullable();
            $table->string('publish_status', 16)->default('draft');
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
            $table->timestampTz('deleted_at')->nullable();
        });

        DB::statement("CREATE INDEX idx_activities_publish_start ON activities (publish_status, start_at) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_activities_registration_window ON activities (publish_status, registration_start_at, registration_end_at) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_activities_category_status ON activities (category, publish_status) WHERE deleted_at IS NULL");

        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_title_not_blank CHECK (char_length(btrim(title)) > 0)");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_location_not_blank CHECK (char_length(btrim(location)) > 0)");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_category CHECK (category IN ('specimen_making', 'lecture', 'campus_tour', 'other'))");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_time_order CHECK (end_at > start_at)");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_registration_time_order CHECK (registration_start_at < registration_end_at)");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_registration_end_before_start CHECK (registration_end_at <= start_at)");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_capacity_positive CHECK (capacity > 0)");
        DB::statement("ALTER TABLE activities ADD CONSTRAINT chk_activities_publish_status CHECK (publish_status IN ('draft', 'published', 'offline'))");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('activities');
    }
};
