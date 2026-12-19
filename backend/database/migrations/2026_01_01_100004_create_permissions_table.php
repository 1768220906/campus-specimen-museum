<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('permissions', function (Blueprint $table) {
            $table->bigInteger('id')->generatedAs()->primary();
            $table->string('code', 100);
            $table->string('name', 100);
            $table->string('module', 40);
            $table->string('permission_type', 12);
            $table->string('description', 255)->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('code', 'uq_permissions_code');
            $table->index(['module', 'sort_order'], 'idx_permissions_module_sort');
        });

        DB::statement("ALTER TABLE permissions ADD CONSTRAINT chk_permissions_code_not_blank CHECK (btrim(code) <> '')");
        DB::statement("ALTER TABLE permissions ADD CONSTRAINT chk_permissions_name_not_blank CHECK (btrim(name) <> '')");
        DB::statement("ALTER TABLE permissions ADD CONSTRAINT chk_permissions_module_not_blank CHECK (btrim(module) <> '')");
        DB::statement("ALTER TABLE permissions ADD CONSTRAINT chk_permissions_permission_type CHECK (permission_type IN ('menu', 'action'))");
        DB::statement('ALTER TABLE permissions ADD CONSTRAINT chk_permissions_sort_order_non_negative CHECK (sort_order >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('permissions');
    }
};
