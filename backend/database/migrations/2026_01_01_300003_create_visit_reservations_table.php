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
        Schema::create('visit_reservations', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('reservation_no', 32);
            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('time_slot_id')
                ->constrained('visit_time_slots')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->date('visit_date');
            $table->string('slot_name', 50);
            $table->time('slot_start_time');
            $table->time('slot_end_time');
            $table->integer('party_size');
            $table->string('contact_name', 50);
            $table->string('contact_phone', 20);
            $table->text('visit_note')->nullable();
            $table->string('status', 20)->default('pending_review');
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
            $table->string('arrival_result', 12)->nullable();
            $table->integer('actual_attendee_count')->nullable();
            $table->timestampTz('checked_in_at')->nullable();
            $table->foreignId('checked_in_by')
                ->nullable()
                ->constrained('admin_users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->text('checkin_note')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('reservation_no', 'uq_visit_reservations_no');
            $table->index(['status', 'visit_date'], 'idx_visit_reservations_status_date');
        });

        DB::statement("CREATE UNIQUE INDEX uq_visit_reservations_active_user_slot ON visit_reservations (user_id, visit_date, time_slot_id) WHERE status IN ('pending_review', 'approved')");
        DB::statement("CREATE INDEX idx_visit_reservations_quota ON visit_reservations (time_slot_id, visit_date, status) INCLUDE (party_size)");
        DB::statement("CREATE INDEX idx_visit_reservations_user_status ON visit_reservations (user_id, status, visit_date DESC)");

        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_reservation_no_not_blank CHECK (char_length(btrim(reservation_no)) > 0)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_slot_name_not_blank CHECK (char_length(btrim(slot_name)) > 0)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_slot_time_order CHECK (slot_start_time < slot_end_time)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_party_size_positive CHECK (party_size > 0)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_contact_name_not_blank CHECK (char_length(btrim(contact_name)) > 0)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_contact_phone_not_blank CHECK (char_length(btrim(contact_phone)) > 0)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_status CHECK (status IN ('pending_review', 'approved', 'rejected', 'cancelled', 'completed'))");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_review_consistency CHECK (
            (status = 'pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL)
            OR (
                status IN ('approved', 'rejected', 'completed')
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
                AND (status <> 'rejected' OR (review_note IS NOT NULL AND char_length(btrim(review_note)) > 0))
            )
            OR status = 'cancelled'
        )");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_cancelled_by_type CHECK (cancelled_by_type IS NULL OR cancelled_by_type IN ('user', 'admin'))");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_cancellation_consistency CHECK (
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
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_arrival_result CHECK (arrival_result IS NULL OR arrival_result IN ('attended', 'no_show'))");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_actual_attendee_count_non_negative CHECK (actual_attendee_count IS NULL OR actual_attendee_count >= 0)");
        DB::statement("ALTER TABLE visit_reservations ADD CONSTRAINT chk_visit_reservations_arrival_consistency CHECK (
            (
                status = 'completed'
                AND arrival_result IS NOT NULL
                AND actual_attendee_count IS NOT NULL
                AND checked_in_at IS NOT NULL
                AND checked_in_by IS NOT NULL
                AND (
                    (arrival_result = 'attended' AND actual_attendee_count > 0)
                    OR (arrival_result = 'no_show' AND actual_attendee_count = 0)
                )
            )
            OR (
                status <> 'completed'
                AND arrival_result IS NULL
                AND actual_attendee_count IS NULL
                AND checked_in_at IS NULL
                AND checked_in_by IS NULL
                AND checkin_note IS NULL
            )
        )");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('visit_reservations');
    }
};
