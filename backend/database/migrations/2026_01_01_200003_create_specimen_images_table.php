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
        Schema::create('specimen_images', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('specimen_id')
                ->constrained('specimens')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->string('image_path', 500);
            $table->string('original_name', 255)->nullable();
            $table->string('mime_type', 100);
            $table->bigInteger('file_size_bytes');
            $table->integer('sort_order')->default(0);
            $table->boolean('is_cover')->default(false);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->index(['specimen_id', 'sort_order'], 'idx_specimen_images_order');
        });

        DB::statement("CREATE UNIQUE INDEX uq_specimen_images_cover ON specimen_images (specimen_id) WHERE is_cover = TRUE");

        DB::statement("ALTER TABLE specimen_images ADD CONSTRAINT chk_specimen_images_image_path_not_blank CHECK (char_length(btrim(image_path)) > 0)");
        DB::statement("ALTER TABLE specimen_images ADD CONSTRAINT chk_specimen_images_mime_type_not_blank CHECK (char_length(btrim(mime_type)) > 0)");
        DB::statement("ALTER TABLE specimen_images ADD CONSTRAINT chk_specimen_images_file_size_positive CHECK (file_size_bytes > 0)");
        DB::statement("ALTER TABLE specimen_images ADD CONSTRAINT chk_specimen_images_sort_order_non_negative CHECK (sort_order >= 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_images');
    }
};
