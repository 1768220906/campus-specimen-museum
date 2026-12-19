<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->bigInteger('id')->generatedAs()->primary();
            $table->string('openid', 64);
            $table->string('unionid', 64)->nullable();
            $table->string('avatar_url', 500)->nullable();
            $table->string('nickname', 100)->nullable();
            $table->string('real_name', 50)->nullable();
            $table->string('identity_type', 20)->nullable();
            $table->string('student_staff_no', 50)->nullable();
            $table->string('college', 100)->nullable();
            $table->string('phone', 20)->nullable();
            $table->string('status', 16)->default('active');
            $table->timestampTz('last_login_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('openid', 'uq_users_openid');
            $table->unique('unionid', 'uq_users_unionid');
            $table->unique('phone', 'uq_users_phone');
            $table->index('real_name', 'idx_users_real_name');
            $table->index('student_staff_no', 'idx_users_student_staff_no');
        });

        DB::statement("ALTER TABLE users ADD CONSTRAINT chk_users_openid_not_blank CHECK (btrim(openid) <> '')");
        DB::statement("ALTER TABLE users ADD CONSTRAINT chk_users_identity_type CHECK (identity_type IN ('student', 'teacher', 'other_campus'))");
        DB::statement("ALTER TABLE users ADD CONSTRAINT chk_users_status CHECK (status IN ('active', 'disabled'))");

        DB::statement('CREATE INDEX idx_users_status_created ON users (status, created_at DESC)');
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
