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
        Schema::create('specimens', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('category_id')
                ->constrained('specimen_categories')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('specimen_code', 40);
            $table->string('name', 120);
            $table->string('scientific_name', 200)->nullable();
            $table->string('aliases', 255)->nullable();
            $table->string('collection_location', 255)->nullable();
            $table->date('collection_date')->nullable();
            $table->string('collector', 100)->nullable();
            $table->string('specimen_source', 150)->nullable();
            $table->text('morphology')->nullable();
            $table->text('science_value')->nullable();
            $table->text('popular_intro')->nullable();
            $table->string('preservation_method', 100)->nullable();
            $table->string('storage_location', 255)->nullable();
            $table->integer('total_quantity')->default(0);
            $table->integer('available_quantity')->default(0);
            $table->integer('borrowed_quantity')->default(0);
            $table->integer('abnormal_pending_quantity')->default(0);
            $table->boolean('allow_borrow')->default(false);
            $table->string('display_status', 16)->default('draft');
            $table->integer('view_count')->default(0);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();
            $table->timestampTz('deleted_at')->nullable();

            $table->unique('specimen_code', 'uq_specimens_code');
            $table->index('category_id', 'idx_specimens_category');
            $table->index('name', 'idx_specimens_name');
        });

        DB::statement("ALTER TABLE specimens ADD CONSTRAINT chk_specimens_specimen_code_not_blank CHECK (char_length(btrim(specimen_code)) > 0)");
        DB::statement("ALTER TABLE specimens ADD CONSTRAINT chk_specimens_name_not_blank CHECK (char_length(btrim(name)) > 0)");
        DB::statement("ALTER TABLE specimens ADD CONSTRAINT chk_specimens_quantities_non_negative CHECK (total_quantity >= 0 AND available_quantity >= 0 AND borrowed_quantity >= 0 AND abnormal_pending_quantity >= 0)");
        DB::statement("ALTER TABLE specimens ADD CONSTRAINT chk_specimens_inventory_identity CHECK (total_quantity = available_quantity + borrowed_quantity + abnormal_pending_quantity)");
        DB::statement("ALTER TABLE specimens ADD CONSTRAINT chk_specimens_display_status CHECK (display_status IN ('draft', 'published', 'offline'))");
        DB::statement("ALTER TABLE specimens ADD CONSTRAINT chk_specimens_view_count_non_negative CHECK (view_count >= 0)");

        DB::statement("CREATE INDEX idx_specimens_public_list ON specimens (display_status, category_id, created_at DESC) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_specimens_borrowable ON specimens (display_status, allow_borrow, available_quantity) WHERE deleted_at IS NULL");
        DB::statement("CREATE INDEX idx_specimens_hot ON specimens (view_count DESC) WHERE display_status = 'published' AND deleted_at IS NULL");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimens');
    }
};
