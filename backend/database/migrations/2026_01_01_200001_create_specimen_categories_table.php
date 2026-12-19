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
        Schema::create('specimen_categories', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('name', 100);
            $table->string('code', 32);
            $table->string('image_path', 500)->nullable();
            $table->text('description')->nullable();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_enabled')->default(true);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('code', 'uq_specimen_categories_code');
            $table->index(['is_enabled', 'sort_order'], 'idx_specimen_categories_sort');
        });

        DB::statement("ALTER TABLE specimen_categories ADD CONSTRAINT chk_specimen_categories_name_not_blank CHECK (char_length(btrim(name)) > 0)");
        DB::statement("ALTER TABLE specimen_categories ADD CONSTRAINT chk_specimen_categories_code_not_blank CHECK (char_length(btrim(code)) > 0)");
        DB::statement("ALTER TABLE specimen_categories ADD CONSTRAINT chk_specimen_categories_sort_order_non_negative CHECK (sort_order >= 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_categories');
    }
};
