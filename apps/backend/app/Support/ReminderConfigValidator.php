<?php

namespace App\Support;

use RuntimeException;

/**
 * Validates deployment-level REMINDER_ADVANCE_HOURS at application boot.
 *
 * Per architecture doc (12.2 / BE-Q09):
 * - Must be a positive integer.
 * - Missing or invalid format fails fast at boot/config validation (does NOT silently fallback to 24
 *   and is NOT mapped to runtime DB 50301).
 */
class ReminderConfigValidator
{
    public static function validate(): int
    {
        $raw = config('reminder.advance_hours');

        if ($raw === null || $raw === '') {
            throw new RuntimeException(
                'Deployment configuration error: REMINDER_ADVANCE_HOURS must be configured as a positive integer.'
            );
        }

        if (is_int($raw)) {
            $value = $raw;
        } elseif (is_string($raw) && preg_match('/^[1-9]\d*$/', trim($raw)) === 1) {
            $value = (int) trim($raw);
        } else {
            throw new RuntimeException(
                'Deployment configuration error: REMINDER_ADVANCE_HOURS must be a positive integer.'
            );
        }

        if ($value <= 0) {
            throw new RuntimeException(
                'Deployment configuration error: REMINDER_ADVANCE_HOURS must be greater than zero.'
            );
        }

        return $value;
    }
}
