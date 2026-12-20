<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Reminder Advance Hours (Read-only deployment config)
    |--------------------------------------------------------------------------
    |
    | Must be configured as a positive integer via REMINDER_ADVANCE_HOURS.
    | No silent fallback to 24 at runtime; validated during application boot.
    |
    */
    'advance_hours' => env('REMINDER_ADVANCE_HOURS'),

    /*
    |--------------------------------------------------------------------------
    | Internal HTTP Cron Trigger Secret
    |--------------------------------------------------------------------------
    |
    | Shared secret required by POST /api/v1/internal/reminders/run when a
    | serverless scheduler triggers `museum:send-reminders`. Empty disables
    | the endpoint (fail-closed).
    |
    */
    'cron_secret' => env('REMINDER_CRON_SECRET', ''),
];
