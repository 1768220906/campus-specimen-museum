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
        Schema::create('science_article_categories', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('name', 100);
            $table->integer('sort_order')->default(0);
            $table->boolean('is_enabled')->default(true);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('name', 'uq_science_article_categories_name');
            $table->index(['is_enabled', 'sort_order'], 'idx_science_article_categories_sort');
        });

        DB::statement("ALTER TABLE science_article_categories ADD CONSTRAINT chk_science_article_categories_name_not_blank CHECK (char_length(btrim(name)) > 0)");
        DB::statement("ALTER TABLE science_article_categories ADD CONSTRAINT chk_science_article_categories_sort_order_non_negative CHECK (sort_order >= 0)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('science_article_categories');
    }
};
