<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_user_roles', function (Blueprint $table) {
            $table->bigInteger('id')->generatedAs()->primary();
            $table->bigInteger('admin_user_id');
            $table->bigInteger('role_id');
            $table->timestampTz('created_at')->useCurrent();

            $table->unique(['admin_user_id', 'role_id'], 'uq_admin_user_roles_pair');
            $table->index('role_id', 'idx_admin_user_roles_role');

            $table->foreign('admin_user_id', 'fk_admin_user_roles_admin_user_id')
                ->references('id')
                ->on('admin_users')
                ->cascadeOnDelete()
                ->noActionOnUpdate();
            $table->foreign('role_id', 'fk_admin_user_roles_role_id')
                ->references('id')
                ->on('roles')
                ->restrictOnDelete()
                ->noActionOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_user_roles');
    }
};
