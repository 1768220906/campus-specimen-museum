<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->bigInteger('id')->generatedAs()->primary();
            $table->string('code', 32);
            $table->string('name', 50);
            $table->string('description', 255)->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('code', 'uq_roles_code');
            $table->unique('name', 'uq_roles_name');
        });

        DB::statement("ALTER TABLE roles ADD CONSTRAINT chk_roles_code CHECK (code IN ('super_admin', 'specimen_admin', 'reservation_admin', 'borrowing_admin', 'content_admin'))");
        DB::statement("ALTER TABLE roles ADD CONSTRAINT chk_roles_name_not_blank CHECK (btrim(name) <> '')");
        DB::statement('ALTER TABLE roles ADD CONSTRAINT chk_roles_sort_order_non_negative CHECK (sort_order >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('roles');
    }
};
