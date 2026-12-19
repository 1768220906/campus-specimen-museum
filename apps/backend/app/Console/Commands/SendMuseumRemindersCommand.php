<?php

namespace App\Console\Commands;

use App\Services\NotificationService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Throwable;

class SendMuseumRemindersCommand extends Command
{
    protected $signature = 'museum:send-reminders';

    protected $description = '发送参观预约、标本借用到期/逾期及活动开始提醒通知';

    public function handle(NotificationService $notifications): int
    {
        $hours = (int) config('reminder.advance_hours');

        if ($hours <= 0) {
            $this->error('REMINDER_ADVANCE_HOURS 未配置或不是正整数，无法发送提醒。');

            return self::FAILURE;
        }

        $now = now();
        $until = $now->copy()->addHours($hours);
        $created = 0;

        $steps = [
            'overdue_borrowings' => fn () => $this->notifyOverdueBorrowings($notifications, $now),
            'due_borrowings' => fn () => $this->notifyDueBorrowings($notifications, $now, $until),
            'upcoming_reservations' => fn () => $this->notifyUpcomingReservations($notifications, $now, $until),
            'upcoming_activity_registrations' => fn () => $this->notifyUpcomingActivityRegistrations($notifications, $now, $until),
        ];

        foreach ($steps as $step => $callback) {
            try {
                $created += (int) $callback();
            } catch (Throwable $e) {
                Log::error('Museum reminder step failed', [
                    'step' => $step,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $this->info("博物馆提醒任务执行完成，新增通知 {$created} 条。");

        return self::SUCCESS;
    }

    private function notifyUpcomingReservations(NotificationService $notifications, Carbon $now, Carbon $until): int
    {
        if (!Schema::hasTable('visit_reservations')) {
            return 0;
        }

        $schedule = $this->resolveSchedule(
            'visit_reservations',
            ['visit_start_at', 'start_at', 'visit_at', 'visit_datetime', 'start_time', 'reserved_start_at', 'visit_start_time'],
            ['visit_date', 'reservation_date', 'date'],
            ['visit_time', 'visit_time_slot', 'time_slot', 'visit_period', 'time_period', 'period']
        );

        $columns = $schedule['columns'];
        if (!in_array('status', $columns, true)) {
            return 0;
        }

        $userColumn = $this->pick($columns, [
            'user_id',
            'applicant_user_id',
            'visitor_id',
            'created_by',
            'contact_user_id',
        ]);
        $numberColumn = $this->pick($columns, [
            'reservation_no',
            'res_no',
            'booking_no',
            'order_no',
            'no',
            'code',
        ]);

        $query = DB::table('visit_reservations')->where('status', 'approved');

        if ($schedule['datetime'] !== null) {
            $datetimeColumn = $schedule['datetime'];
            $query->whereNotNull($datetimeColumn)->whereBetween($datetimeColumn, [$now, $until]);
            $rows = $query->get();
            $startResolver = fn ($row) => $this->parseDateTime($row->{$datetimeColumn} ?? null);
        } elseif ($schedule['date'] !== null) {
            $dateColumn = $schedule['date'];
            $timeColumn = $schedule['time'];
            $query->whereNotNull($dateColumn)->whereBetween($dateColumn, [
                $now->toDateString(),
                $until->copy()->addDay()->toDateString(),
            ]);
            $rows = $query->get();
            $startResolver = fn ($row) => $this->combineDateAndTime(
                $row->{$dateColumn} ?? null,
                $timeColumn !== null ? ($row->{$timeColumn} ?? null) : null
            );
        } else {
            return 0;
        }

        $created = 0;
        foreach ($rows as $row) {
            $start = $startResolver($row);
            if ($start === null || $start->lt($now) || $start->gt($until)) {
                continue;
            }

            $userId = $userColumn !== null ? (int) ($row->{$userColumn} ?? 0) : 0;
            if ($userId <= 0) {
                continue;
            }

            $reservationId = (int) $row->id;
            $number = $numberColumn !== null && isset($row->{$numberColumn}) && $row->{$numberColumn} !== ''
                ? (string) $row->{$numberColumn}
                : (string) $reservationId;

            $title = '参观预约即将开始';
            $content = "预约单 {$number} 的参观时间为 {$start->format('Y-m-d H:i')}，请提前到馆。";
            $dedupKey = "reservation:{$reservationId}:upcoming";

            if ($notifications->sendForReservation(
                $userId,
                $reservationId,
                'reservation_upcoming',
                $title,
                $content,
                $dedupKey
            )) {
                $created++;
            }
        }

        return $created;
    }

    private function notifyDueBorrowings(NotificationService $notifications, Carbon $now, Carbon $until): int
    {
        if (!Schema::hasTable('specimen_borrowings')) {
            return 0;
        }

        $columns = $this->columns('specimen_borrowings');
        if (!in_array('status', $columns, true) || !in_array('expected_return_date', $columns, true)) {
            return 0;
        }

        $isDate = $this->isDateOnlyColumn('specimen_borrowings', 'expected_return_date');
        $userColumn = $this->pick($columns, [
            'user_id',
            'applicant_user_id',
            'borrower_user_id',
            'borrower_id',
            'created_by',
        ]);
        $numberColumn = $this->pick($columns, [
            'borrowing_no',
            'borrow_no',
            'application_no',
            'no',
            'code',
        ]);

        $query = DB::table('specimen_borrowings')
            ->whereIn('status', ['lent', 'partially_returned'])
            ->whereNotNull('expected_return_date');

        if ($isDate) {
            $query->whereBetween('expected_return_date', [$now->toDateString(), $until->toDateString()]);
        } else {
            $query->whereBetween('expected_return_date', [$now, $until]);
        }

        $rows = $query->get();
        $created = 0;

        foreach ($rows as $row) {
            $userId = $userColumn !== null ? (int) ($row->{$userColumn} ?? 0) : 0;
            if ($userId <= 0) {
                continue;
            }

            $borrowingId = (int) $row->id;
            $number = $numberColumn !== null && isset($row->{$numberColumn}) && $row->{$numberColumn} !== ''
                ? (string) $row->{$numberColumn}
                : (string) $borrowingId;
            $dueText = $this->formatDueDate($row->expected_return_date, $isDate);

            $title = '标本借用即将到期';
            $content = "借用单 {$number} 预计于 {$dueText} 归还，请按时办理归还手续。";
            $dedupKey = "borrowing:{$borrowingId}:due";

            if ($notifications->sendForBorrowing(
                $userId,
                $borrowingId,
                'borrowing_due',
                $title,
                $content,
                $dedupKey
            )) {
                $created++;
            }
        }

        return $created;
    }

    private function notifyOverdueBorrowings(NotificationService $notifications, Carbon $now): int
    {
        if (!Schema::hasTable('specimen_borrowings')) {
            return 0;
        }

        $columns = $this->columns('specimen_borrowings');
        if (!in_array('status', $columns, true) || !in_array('expected_return_date', $columns, true)) {
            return 0;
        }

        $isDate = $this->isDateOnlyColumn('specimen_borrowings', 'expected_return_date');
        $userColumn = $this->pick($columns, [
            'user_id',
            'applicant_user_id',
            'borrower_user_id',
            'borrower_id',
            'created_by',
        ]);
        $numberColumn = $this->pick($columns, [
            'borrowing_no',
            'borrow_no',
            'application_no',
            'no',
            'code',
        ]);

        $query = DB::table('specimen_borrowings')
            ->whereIn('status', ['lent', 'partially_returned'])
            ->whereNotNull('expected_return_date');

        if ($isDate) {
            $query->where('expected_return_date', '<', $now->toDateString());
        } else {
            $query->where('expected_return_date', '<', $now);
        }

        $rows = $query->get();
        if ($rows->isEmpty()) {
            return 0;
        }

        $ids = $rows->pluck('id')->all();
        $update = ['status' => 'overdue'];
        if (in_array('updated_at', $columns, true)) {
            $update['updated_at'] = $now;
        }

        DB::table('specimen_borrowings')->whereIn('id', $ids)->update($update);

        $created = 0;
        foreach ($rows as $row) {
            $userId = $userColumn !== null ? (int) ($row->{$userColumn} ?? 0) : 0;
            if ($userId <= 0) {
                continue;
            }

            $borrowingId = (int) $row->id;
            $number = $numberColumn !== null && isset($row->{$numberColumn}) && $row->{$numberColumn} !== ''
                ? (string) $row->{$numberColumn}
                : (string) $borrowingId;
            $dueText = $this->formatDueDate($row->expected_return_date, $isDate);

            $title = '标本借用已逾期';
            $content = "借用单 {$number} 已超过预计归还日期 {$dueText}，请尽快办理归还。";
            $dedupKey = "borrowing:{$borrowingId}:overdue_first";

            if ($notifications->sendForBorrowing(
                $userId,
                $borrowingId,
                'borrowing_overdue_first',
                $title,
                $content,
                $dedupKey
            )) {
                $created++;
            }
        }

        return $created;
    }

    private function notifyUpcomingActivityRegistrations(NotificationService $notifications, Carbon $now, Carbon $until): int
    {
        if (!Schema::hasTable('activity_registrations') || !Schema::hasTable('activities')) {
            return 0;
        }

        $registrationColumns = $this->columns('activity_registrations');
        if (!in_array('status', $registrationColumns, true)) {
            return 0;
        }

        $joinKey = $this->pick($registrationColumns, ['activity_id']);
        if ($joinKey === null) {
            return 0;
        }

        $userColumn = $this->pick($registrationColumns, [
            'user_id',
            'applicant_user_id',
            'participant_user_id',
            'member_id',
            'created_by',
        ]);

        $schedule = $this->resolveSchedule(
            'activities',
            ['start_at', 'start_time', 'start_datetime', 'activity_start_at', 'begin_at', 'activity_start_time'],
            ['activity_date', 'start_date', 'date'],
            ['start_time', 'begin_time', 'activity_start_time']
        );

        $activityColumns = $schedule['columns'];
        $titleColumn = $this->pick($activityColumns, ['title', 'name', 'activity_name']);

        $select = ['r.*'];
        if ($schedule['datetime'] !== null) {
            $select[] = 'a.' . $schedule['datetime'] . ' as __schedule_datetime';
        }
        if ($schedule['date'] !== null) {
            $select[] = 'a.' . $schedule['date'] . ' as __schedule_date';
        }
        if ($schedule['time'] !== null) {
            $select[] = 'a.' . $schedule['time'] . ' as __schedule_time';
        }
        if ($titleColumn !== null) {
            $select[] = 'a.' . $titleColumn . ' as __activity_title';
        }

        $query = DB::table('activity_registrations as r')
            ->join('activities as a', 'a.id', '=', 'r.' . $joinKey)
            ->where('r.status', 'approved');

        if ($schedule['datetime'] !== null) {
            $query->whereNotNull('a.' . $schedule['datetime'])->whereBetween(
                'a.' . $schedule['datetime'],
                [$now, $until]
            );
        } elseif ($schedule['date'] !== null) {
            $query->whereNotNull('a.' . $schedule['date'])->whereBetween(
                'a.' . $schedule['date'],
                [$now->toDateString(), $until->copy()->addDay()->toDateString()]
            );
        } else {
            return 0;
        }

        $rows = $query->select($select)->get();
        $created = 0;

        foreach ($rows as $row) {
            if ($schedule['datetime'] !== null) {
                $start = $this->parseDateTime($row->__schedule_datetime ?? null);
            } else {
                $start = $this->combineDateAndTime(
                    $row->__schedule_date ?? null,
                    $row->__schedule_time ?? null
                );
            }

            if ($start === null || $start->lt($now) || $start->gt($until)) {
                continue;
            }

            $userId = $userColumn !== null ? (int) ($row->{$userColumn} ?? 0) : 0;
            if ($userId <= 0) {
                continue;
            }

            $registrationId = (int) $row->id;
            $activityTitle = isset($row->__activity_title) && $row->__activity_title !== ''
                ? (string) $row->__activity_title
                : '活动';
            $title = '活动即将开始';
            $content = "您报名的活动《{$activityTitle}》将于 {$start->format('Y-m-d H:i')} 开始，请准时参加。";
            $dedupKey = "activity_reg:{$registrationId}:upcoming";

            if ($notifications->sendForActivityRegistration(
                $userId,
                $registrationId,
                'activity_upcoming',
                $title,
                $content,
                $dedupKey
            )) {
                $created++;
            }
        }

        return $created;
    }

    private function resolveSchedule(
        string $table,
        array $datetimeCandidates,
        array $dateCandidates,
        array $timeCandidates
    ): array {
        $columns = $this->columns($table);
        $datetime = null;
        $date = null;
        $time = null;

        foreach ($datetimeCandidates as $candidate) {
            if (!in_array($candidate, $columns, true)) {
                continue;
            }

            $type = $this->columnType($table, $candidate);

            if ($this->isTimeOnlyType($type)) {
                if ($time === null) {
                    $time = $candidate;
                }
                continue;
            }

            if ($this->isDateOnlyType($type)) {
                if ($date === null) {
                    $date = $candidate;
                }
                continue;
            }

            $datetime = $candidate;
            break;
        }

        if ($datetime === null) {
            foreach ($dateCandidates as $candidate) {
                if (in_array($candidate, $columns, true)) {
                    $date = $candidate;
                    break;
                }
            }
        }

        if ($time === null) {
            foreach ($timeCandidates as $candidate) {
                if (in_array($candidate, $columns, true)) {
                    $time = $candidate;
                    break;
                }
            }
        }

        return [
            'datetime' => $datetime,
            'date' => $date,
            'time' => $time,
            'columns' => $columns,
        ];
    }

    private function parseDateTime(mixed $value): ?Carbon
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return Carbon::parse((string) $value);
        } catch (Throwable) {
            return null;
        }
    }

    private function combineDateAndTime(mixed $dateValue, mixed $timeValue): ?Carbon
    {
        if ($dateValue === null || $dateValue === '') {
            return null;
        }

        try {
            $date = Carbon::parse((string) $dateValue);
        } catch (Throwable) {
            return null;
        }

        $hour = 9;
        $minute = 0;

        if ($timeValue !== null && trim((string) $timeValue) !== '') {
            $rawTime = strtolower(trim((string) $timeValue));

            if (preg_match('/^(\d{1,2}):(\d{2})/', $rawTime, $matches)) {
                $hour = min(23, max(0, (int) $matches[1]));
                $minute = min(59, max(0, (int) $matches[2]));
            } elseif (str_contains($rawTime, 'morning') || $rawTime === 'am' || str_contains($rawTime, '上午')) {
                $hour = 9;
            } elseif (str_contains($rawTime, 'noon') || str_contains($rawTime, '中午')) {
                $hour = 12;
            } elseif (str_contains($rawTime, 'afternoon') || $rawTime === 'pm' || str_contains($rawTime, '下午')) {
                $hour = 14;
            } elseif (str_contains($rawTime, 'evening') || str_contains($rawTime, 'night') || str_contains($rawTime, '晚上')) {
                $hour = 18;
            }
        }

        return $date->setTime($hour, $minute, 0);
    }

    private function formatDueDate(mixed $value, bool $isDate): string
    {
        try {
            $date = Carbon::parse((string) $value);

            return $isDate ? $date->format('Y-m-d') : $date->format('Y-m-d H:i');
        } catch (Throwable) {
            return (string) $value;
        }
    }

    private function columns(string $table): array
    {
        try {
            return Schema::getColumnListing($table);
        } catch (Throwable) {
            return [];
        }
    }

    private function columnType(string $table, string $column): string
    {
        try {
            return strtolower((string) Schema::getColumnType($table, $column));
        } catch (Throwable) {
            return '';
        }
    }

    private function isDateOnlyColumn(string $table, string $column): bool
    {
        return $this->isDateOnlyType($this->columnType($table, $column));
    }

    private function isDateOnlyType(string $type): bool
    {
        $type = strtolower($type);

        return str_contains($type, 'date') && !str_contains($type, 'time');
    }

    private function isTimeOnlyType(string $type): bool
    {
        $type = strtolower($type);

        return str_contains($type, 'time')
            && !str_contains($type, 'stamp')
            && !str_contains($type, 'datetime')
            && !str_contains($type, 'date');
    }

    private function pick(array $columns, array $candidates): ?string
    {
        foreach ($candidates as $candidate) {
            if (in_array($candidate, $columns, true)) {
                return $candidate;
            }
        }

        return null;
    }
}
