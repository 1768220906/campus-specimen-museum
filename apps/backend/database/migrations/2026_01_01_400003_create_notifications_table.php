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
        Schema::create('notifications', function (Blueprint $table) {
            $table->bigInteger('id', true)->generatedAs();
            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('notification_type', 48);
            $table->string('title', 120);
            $table->text('content');
            $table->string('business_type', 24);
            $table->foreignId('visit_reservation_id')
                ->nullable()
                ->constrained('visit_reservations')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('specimen_borrowing_id')
                ->nullable()
                ->constrained('specimen_borrowings')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->foreignId('activity_registration_id')
                ->nullable()
                ->constrained('activity_registrations')
                ->restrictOnDelete()
                ->noActionOnUpdate();
            $table->string('dedup_key', 160);
            $table->timestampTz('read_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();

            $table->unique('dedup_key', 'uq_notifications_dedup_key');
            $table->index('visit_reservation_id', 'idx_notifications_reservation');
            $table->index('specimen_borrowing_id', 'idx_notifications_borrowing');
            $table->index('activity_registration_id', 'idx_notifications_activity_registration');
        });

        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_notification_type CHECK (notification_type IN ('reservation_approved', 'reservation_rejected', 'reservation_upcoming', 'borrowing_approved', 'borrowing_rejected', 'borrowing_due', 'borrowing_overdue_first', 'return_completed', 'activity_registration_approved', 'activity_registration_rejected', 'activity_upcoming'))");
        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_title_not_blank CHECK (char_length(btrim(title)) > 0)");
        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_content_not_blank CHECK (char_length(btrim(content)) > 0)");
        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_business_type CHECK (business_type IN ('visit_reservation', 'specimen_borrowing', 'activity_registration'))");
        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_dedup_key_not_blank CHECK (char_length(btrim(dedup_key)) > 0)");
        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_business_consistency CHECK (
            (
                business_type = 'visit_reservation'
                AND visit_reservation_id IS NOT NULL
                AND specimen_borrowing_id IS NULL
                AND activity_registration_id IS NULL
            )
            OR (
                business_type = 'specimen_borrowing'
                AND visit_reservation_id IS NULL
                AND specimen_borrowing_id IS NOT NULL
                AND activity_registration_id IS NULL
            )
            OR (
                business_type = 'activity_registration'
                AND visit_reservation_id IS NULL
                AND specimen_borrowing_id IS NULL
                AND activity_registration_id IS NOT NULL
            )
        )");
        DB::statement("ALTER TABLE notifications ADD CONSTRAINT chk_notifications_type_business_consistency CHECK (
            (
                notification_type IN ('reservation_approved', 'reservation_rejected', 'reservation_upcoming')
                AND business_type = 'visit_reservation'
            )
            OR (
                notification_type IN ('borrowing_approved', 'borrowing_rejected', 'borrowing_due', 'borrowing_overdue_first', 'return_completed')
                AND business_type = 'specimen_borrowing'
            )
            OR (
                notification_type IN ('activity_registration_approved', 'activity_registration_rejected', 'activity_upcoming')
                AND business_type = 'activity_registration'
            )
        )");

        DB::statement("CREATE INDEX idx_notifications_user_read_created ON notifications (user_id, read_at, created_at DESC)");
        DB::statement("CREATE INDEX idx_notifications_user_unread ON notifications (user_id, created_at DESC) WHERE read_at IS NULL");
        DB::statement("CREATE INDEX idx_notifications_user_type_created ON notifications (user_id, notification_type, created_at DESC)");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('notifications');
    }
};
