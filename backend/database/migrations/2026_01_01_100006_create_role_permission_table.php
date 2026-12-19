<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('role_permission', function (Blueprint $table) {
            $table->bigInteger('id')->generatedAs()->primary();
            $table->bigInteger('role_id');
            $table->bigInteger('permission_id');
            $table->timestampTz('created_at')->useCurrent();

            $table->unique(['role_id', 'permission_id'], 'uq_role_permission_pair');
            $table->index('permission_id', 'idx_role_permission_permission');

            $table->foreign('role_id', 'fk_role_permission_role_id')
                ->references('id')
                ->on('roles')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreign('permission_id', 'fk_role_permission_permission_id')
                ->references('id')
                ->on('permissions')
                ->restrictOnDelete()
                ->noActionOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('role_permission');
    }
};
