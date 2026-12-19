<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('museum:send-reminders')->everyTenMinutes()->withoutOverlapping();
