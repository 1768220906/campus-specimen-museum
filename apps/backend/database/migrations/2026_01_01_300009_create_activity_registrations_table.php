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
        Schema::create('activity_registrations', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('activity_id')
                ->constrained('activities')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('status', 24);
            $table->timestampTz('registered_at')->useCurrent();
            $table->foreignId('reviewed_by')
                ->nullable()
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('reviewed_at')->nullable();
            $table->text('review_note')->nullable();
            $table->string('cancelled_by_type', 10)->nullable();
            $table->foreignId('cancelled_by_admin_id')
                ->nullable()
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('cancelled_at')->nullable();
            $table->text('cancel_reason')->nullable();
            $table->foreignId('attendance_recorded_by')
                ->nullable()
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->timestampTz('attendance_recorded_at')->nullable();
            $table->text('attendance_note')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique(['activity_id', 'user_id'], 'uq_activity_registrations_user');
            $table->index(['activity_id', 'status'], 'idx_activity_registrations_status');
        });

        DB::statement("CREATE INDEX idx_activity_registrations_user_status ON activity_registrations (user_id, status, registered_at DESC)");
        DB::statement("CREATE INDEX idx_activity_registrations_status_registered ON activity_registrations (status, registered_at DESC)");

        DB::statement("ALTER TABLE activity_registrations ADD CONSTRAINT chk_activity_registrations_status CHECK (status IN ('pending_review', 'approved', 'rejected', 'cancelled', 'attended', 'no_show'))");
        DB::statement("ALTER TABLE activity_registrations ADD CONSTRAINT chk_activity_registrations_review_consistency CHECK (
            (
                status = 'pending_review'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
                AND review_note IS NULL
            )
            OR (
                status = 'rejected'
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
                AND review_note IS NOT NULL
                AND char_length(btrim(review_note)) > 0
            )
            OR (
                status IN ('approved', 'cancelled', 'attended', 'no_show')
                AND (
                    (reviewed_by IS NULL AND reviewed_at IS NULL)
                    OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
                )
                AND (review_note IS NULL OR char_length(btrim(review_note)) > 0)
            )
        )");
        DB::statement("ALTER TABLE activity_registrations ADD CONSTRAINT chk_activity_registrations_cancelled_by_type CHECK (cancelled_by_type IS NULL OR cancelled_by_type IN ('user', 'admin'))");
        DB::statement("ALTER TABLE activity_registrations ADD CONSTRAINT chk_activity_registrations_cancellation_consistency CHECK (
            (
                status = 'cancelled'
                AND cancelled_by_type IS NOT NULL
                AND cancelled_at IS NOT NULL
                AND (
                    (cancelled_by_type = 'user' AND cancelled_by_admin_id IS NULL)
                    OR (
                        cancelled_by_type = 'admin'
                        AND cancelled_by_admin_id IS NOT NULL
                        AND cancel_reason IS NOT NULL
                        AND char_length(btrim(cancel_reason)) > 0
                    )
                )
            )
            OR (
                status <> 'cancelled'
                AND cancelled_by_type IS NULL
                AND cancelled_by_admin_id IS NULL
                AND cancelled_at IS NULL
                AND cancel_reason IS NULL
            )
        )");
        DB::statement("ALTER TABLE activity_registrations ADD CONSTRAINT chk_activity_registrations_attendance_consistency CHECK (
            (
                status IN ('attended', 'no_show')
                AND attendance_recorded_by IS NOT NULL
                AND attendance_recorded_at IS NOT NULL
            )
            OR (
                status NOT IN ('attended', 'no_show')
                AND attendance_recorded_by IS NULL
                AND attendance_recorded_at IS NULL
                AND attendance_note IS NULL
            )
        )");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_registrations');
    }
};
