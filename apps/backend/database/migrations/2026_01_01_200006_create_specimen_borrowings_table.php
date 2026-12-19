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
        Schema::create('specimen_borrowings', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->string('borrowing_no', 32);
            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('specimen_id')
                ->constrained('specimens')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->integer('request_quantity');
            $table->string('purpose_type', 20);
            $table->text('purpose_detail')->nullable();
            $table->date('planned_borrow_date');
            $table->date('expected_return_date');
            $table->string('contact_name', 50);
            $table->string('contact_phone', 20);
            $table->string('status', 24)->default('pending_review');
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
            $table->timestampTz('created_at')->useCurrent();
            $table->timestampTz('updated_at')->useCurrent();

            $table->unique('borrowing_no', 'uq_specimen_borrowings_no');
            $table->index(['specimen_id', 'status'], 'idx_specimen_borrowings_specimen_status');
            $table->index(['status', 'expected_return_date'], 'idx_specimen_borrowings_status_due');
            $table->index('expected_return_date', 'idx_specimen_borrowings_due');
        });

        DB::statement("CREATE INDEX idx_specimen_borrowings_user_status ON specimen_borrowings (user_id, status, created_at DESC)");

        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_no_not_blank CHECK (char_length(btrim(borrowing_no)) > 0)");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_contact_name_not_blank CHECK (char_length(btrim(contact_name)) > 0)");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_contact_phone_not_blank CHECK (char_length(btrim(contact_phone)) > 0)");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_request_quantity_positive CHECK (request_quantity > 0)");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_purpose_type CHECK (purpose_type IN ('teaching', 'research', 'campus_display', 'other'))");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_date_order CHECK (expected_return_date >= planned_borrow_date)");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_status CHECK (status IN ('pending_review', 'pending_lend', 'borrowed', 'partially_returned', 'returned', 'rejected', 'cancelled'))");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_review_consistency CHECK (
            (status = 'pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL)
            OR (
                status IN ('pending_lend', 'borrowed', 'partially_returned', 'returned', 'rejected')
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
                AND (status <> 'rejected' OR (review_note IS NOT NULL AND char_length(btrim(review_note)) > 0))
            )
            OR status = 'cancelled'
        )");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_cancelled_by_type CHECK (cancelled_by_type IS NULL OR cancelled_by_type IN ('user', 'admin'))");
        DB::statement("ALTER TABLE specimen_borrowings ADD CONSTRAINT chk_specimen_borrowings_cancellation_consistency CHECK (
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
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('specimen_borrowings');
    }
};
