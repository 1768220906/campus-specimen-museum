<?php

namespace App\Services;

use App\Models\Notification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * In-app Notification trigger service (11 fixed notification types).
 *
 * Per architecture doc:
 * - Always invoked AFTER business transaction commit.
 * - Uses unique `dedup_key` for idempotency (`insertOrIgnore`).
 * - Failures are logged and never roll back committed business operations.
 */
class NotificationService
{
    public function sendForReservation(
        int $userId,
        int $reservationId,
        string $notificationType,
        string $title,
        string $content,
        string $dedupKey,
    ): bool {
        return $this->insertSafely([
            'user_id' => $userId,
            'notification_type' => $notificationType,
            'title' => mb_substr(trim($title), 0, 120),
            'content' => trim($content),
            'business_type' => 'visit_reservation',
            'visit_reservation_id' => $reservationId,
            'specimen_borrowing_id' => null,
            'activity_registration_id' => null,
            'dedup_key' => mb_substr(trim($dedupKey), 0, 160),
            'read_at' => null,
            'created_at' => now(),
        ]);
    }

    public function sendForBorrowing(
        int $userId,
        int $borrowingId,
        string $notificationType,
        string $title,
        string $content,
        string $dedupKey,
    ): bool {
        return $this->insertSafely([
            'user_id' => $userId,
            'notification_type' => $notificationType,
            'title' => mb_substr(trim($title), 0, 120),
            'content' => trim($content),
            'business_type' => 'specimen_borrowing',
            'visit_reservation_id' => null,
            'specimen_borrowing_id' => $borrowingId,
            'activity_registration_id' => null,
            'dedup_key' => mb_substr(trim($dedupKey), 0, 160),
            'read_at' => null,
            'created_at' => now(),
        ]);
    }

    public function sendForActivityRegistration(
        int $userId,
        int $registrationId,
        string $notificationType,
        string $title,
        string $content,
        string $dedupKey,
    ): bool {
        return $this->insertSafely([
            'user_id' => $userId,
            'notification_type' => $notificationType,
            'title' => mb_substr(trim($title), 0, 120),
            'content' => trim($content),
            'business_type' => 'activity_registration',
            'visit_reservation_id' => null,
            'specimen_borrowing_id' => null,
            'activity_registration_id' => $registrationId,
            'dedup_key' => mb_substr(trim($dedupKey), 0, 160),
            'read_at' => null,
            'created_at' => now(),
        ]);
    }

    private function insertSafely(array $row): bool
    {
        try {
            $inserted = DB::table('notifications')->insertOrIgnore([$row]);

            return $inserted > 0;
        } catch (Throwable $e) {
            Log::error('Failed to insert in-app notification after commit', [
                'notification_type' => $row['notification_type'] ?? null,
                'dedup_key' => $row['dedup_key'] ?? null,
                'error' => $e->getMessage(),
            ]);

            return false;
        }
    }
}
