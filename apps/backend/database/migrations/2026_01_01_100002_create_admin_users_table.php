<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('admin_users', function (Blueprint $table) {
            $table->bigInteger('id')->generatedAs()->primary();
            $table->string('username', 64);
            $table->string('name', 50);
            $table->string('password_hash', 255);
            $table->string('phone', 20)->nullable();
            $table->string('status', 16)->default('active');
            $table->boolean('must_change_password')->default(DB::raw('TRUE'));
            $table->timestampTz('last_login_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('username', 'uq_admin_users_username');
            $table->index('name', 'idx_admin_users_name');
            $table->index('status', 'idx_admin_users_status');
        });

        DB::statement("ALTER TABLE admin_users ADD CONSTRAINT chk_admin_users_username_not_blank CHECK (btrim(username) <> '')");
        DB::statement("ALTER TABLE admin_users ADD CONSTRAINT chk_admin_users_name_not_blank CHECK (btrim(name) <> '')");
        DB::statement("ALTER TABLE admin_users ADD CONSTRAINT chk_admin_users_password_hash_not_blank CHECK (btrim(password_hash) <> '')");
        DB::statement("ALTER TABLE admin_users ADD CONSTRAINT chk_admin_users_status CHECK (status IN ('active', 'disabled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_users');
    }
};
