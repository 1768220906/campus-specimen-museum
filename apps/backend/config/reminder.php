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
];
