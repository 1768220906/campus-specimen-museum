<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Models\AdminUser;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class VisitReservationService
{
    /** @var list<string> */
    private const ACTIVE_STATUSES = ['pending_review', 'approved'];

    /** @var list<string> */
    private const ALL_STATUSES = ['pending_review', 'approved', 'rejected', 'cancelled', 'completed'];

    /** @var array<string, string> */
    private const STATUS_LABELS = [
        'pending_review' => '待审核',
        'approved' => '已通过',
        'rejected' => '已拒绝',
        'cancelled' => '已取消',
        'completed' => '已完成',
    ];

    /** @var array<string, string> */
    private const ARRIVAL_LABELS = [
        'attended' => '已到馆',
        'no_show' => '爽约',
    ];

    /** @var array<int, string> */
    private const WEEKDAYS = [
        0 => '周日',
        1 => '周一',
        2 => '周二',
        3 => '周三',
        4 => '周四',
        5 => '周五',
        6 => '周六',
    ];

    public function __construct(
        private readonly SystemSettingService $systemSettingService,
        private readonly OperationLogService $operationLogs,
        private readonly NotificationService $notifications,
    ) {}

    // ---------------------------------------------------------------------
    // U-VIS-01 ~ U-VIS-03
    // ---------------------------------------------------------------------

    /**
     * U-VIS-01 获取预约规则
     *
     * @return array<string, mixed>
     */
    public function getRules(): array
    {
        $settings = $this->systemSettingService->getRow(false);

        return [
            'advance_booking_days' => (int) $settings['advance_booking_days'],
            'max_reservation_people' => (int) $settings['max_reservation_people'],
            'closed_day_note' => $settings['closed_day_note'],
            'reminder_advance_hours' => (int) $settings['reminder_advance_hours'],
        ];
    }

    /**
     * U-VIS-02 获取可预约日期
     *
     * @return array<string, mixed>
     */
    public function getAvailableDates(?string $from = null, ?int $days = null): array
    {
        $settings = $this->systemSettingService->getRow(false);
        $advanceDays = (int) $settings['advance_booking_days'];

        $today = Carbon::today();
        $maxDate = $today->copy()->addDays($advanceDays);

        $startDate = $today->copy();
        if ($from !== null && trim($from) !== '') {
            $parsed = $this->parseDateStrict(trim($from));
            if ($parsed === null) {
                throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '日期格式不正确');
            }
            if ($parsed->lt($today) || $parsed->gt($maxDate)) {
                throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '日期不在允许预约范围内');
            }
            $startDate = $parsed;
        }

        $dayCount = $days ?? $advanceDays;
        if ($dayCount < 1 || $dayCount > 31) {
            throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, '查询天数必须在1至31之间', [
                'errors' => ['days' => ['查询天数必须在1至31之间']],
            ]);
        }

        $endDate = $startDate->copy()->addDays($dayCount - 1);
        if ($endDate->gt($maxDate)) {
            throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '日期不在允许预约范围内');
        }

        $rangeStart = $startDate->toDateString();
        $rangeEnd = $endDate->toDateString();

        $closedDates = DB::table('visit_closed_dates')
            ->whereNull('deleted_at')
            ->whereBetween('closed_date', [$rangeStart, $rangeEnd])
            ->get()
            ->keyBy(fn (object $row): string => $this->normalizeDate($row->closed_date));

        $enabledSlots = DB::table('visit_time_slots')
            ->where('is_enabled', true)
            ->orderBy('id')
            ->get(['id', 'capacity']);

        $occupiedRows = DB::table('visit_reservations')
            ->select('visit_date', 'time_slot_id', DB::raw('SUM(party_size) as occupied'))
            ->whereIn('status', self::ACTIVE_STATUSES)
            ->whereBetween('visit_date', [$rangeStart, $rangeEnd])
            ->groupBy('visit_date', 'time_slot_id')
            ->get();

        $occupiedMap = [];
        foreach ($occupiedRows as $row) {
            $key = $this->normalizeDate($row->visit_date).'|'.(int) $row->time_slot_id;
            $occupiedMap[$key] = (int) $row->occupied;
        }

        $items = [];
        $cursor = $startDate->copy();
        while ($cursor->lte($endDate)) {
            $dateString = $cursor->toDateString();
            $closed = $closedDates->get($dateString);
            $isClosed = $closed !== null;

            $hasAvailableSlot = false;
            if (! $isClosed) {
                foreach ($enabledSlots as $slot) {
                    $occupied = $occupiedMap[$dateString.'|'.(int) $slot->id] ?? 0;
                    if ($occupied < (int) $slot->capacity) {
                        $hasAvailableSlot = true;
                        break;
                    }
                }
            }

            $items[] = [
                'date' => $dateString,
                'weekday' => self::WEEKDAYS[$cursor->dayOfWeek] ?? '',
                'is_closed' => $isClosed,
                'closed_reason' => $isClosed ? $closed->reason : null,
                'has_available_slot' => $hasAvailableSlot,
            ];

            $cursor->addDay();
        }

        return ['items' => $items];
    }

    /**
     * U-VIS-03 获取指定日期可预约时段与剩余名额
     *
     * @return array<string, mixed>
     */
    public function getTimeSlots(string $date): array
    {
        $settings = $this->systemSettingService->getRow(false);
        $advanceDays = (int) $settings['advance_booking_days'];

        $parsed = $this->parseDateStrict(trim($date));
        if ($parsed === null) {
            throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '日期不在允许预约范围内');
        }

        $today = Carbon::today();
        $maxDate = $today->copy()->addDays($advanceDays);
        if ($parsed->lt($today) || $parsed->gt($maxDate)) {
            throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '日期不在允许预约范围内');
        }

        $dateString = $parsed->toDateString();

        $closed = DB::table('visit_closed_dates')
            ->where('closed_date', $dateString)
            ->whereNull('deleted_at')
            ->first();

        $isClosed = $closed !== null;

        $slots = DB::table('visit_time_slots')
            ->where('is_enabled', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        $occupiedRows = DB::table('visit_reservations')
            ->select('time_slot_id', DB::raw('SUM(party_size) as occupied'))
            ->where('visit_date', $dateString)
            ->whereIn('status', self::ACTIVE_STATUSES)
            ->groupBy('time_slot_id')
            ->get();

        $occupiedBySlot = [];
        foreach ($occupiedRows as $row) {
            $occupiedBySlot[(int) $row->time_slot_id] = (int) $row->occupied;
        }

        $timeSlots = [];
        foreach ($slots as $slot) {
            $occupied = $occupiedBySlot[(int) $slot->id] ?? 0;
            $capacity = (int) $slot->capacity;
            $remaining = max(0, $capacity - $occupied);
            $isAvailable = ! $isClosed && $remaining > 0;

            $timeSlots[] = [
                'id' => (int) $slot->id,
                'name' => $slot->name,
                'start_time' => $this->normalizeTime($slot->start_time),
                'end_time' => $this->normalizeTime($slot->end_time),
                'capacity' => $capacity,
                'occupied' => $occupied,
                'remaining' => $remaining,
                'is_enabled' => $this->dbBool($slot->is_enabled),
                'is_available' => $isAvailable,
                'description' => $slot->description,
            ];
        }

        return [
            'date' => $dateString,
            'is_closed' => $isClosed,
            'closure_reason' => $isClosed ? $closed->reason : null,
            'time_slots' => $timeSlots,
        ];
    }

    // ---------------------------------------------------------------------
    // U-VIS-04 ~ U-VIS-08
    // ---------------------------------------------------------------------

    /**
     * U-VIS-04 提交参观预约
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function submit(User $user, array $data): array
    {
        $slotId = $this->parseInteger($data['time_slot_id'] ?? null);
        if ($slotId === null || $slotId <= 0) {
            throw $this->validationError('参观时段参数不合法', 'time_slot_id', '参观时段参数不合法');
        }

        $visitDateInput = is_string($data['visit_date'] ?? null) ? trim($data['visit_date']) : '';
        $visitDate = $this->parseDateStrict($visitDateInput);
        if ($visitDate === null) {
            throw $this->validationError('参观日期格式不正确', 'visit_date', '日期格式不正确');
        }
        $visitDateString = $visitDate->toDateString();

        $partySize = $this->parseInteger($data['party_size'] ?? null);
        if ($partySize === null || $partySize <= 0) {
            throw $this->validationError('预约人数必须为正整数', 'party_size', '预约人数必须为正整数');
        }

        $contactName = is_string($data['contact_name'] ?? null) ? trim($data['contact_name']) : '';
        if ($contactName === '' || mb_strlen($contactName) > 50) {
            throw $this->validationError('联系人姓名不能为空且不超过50个字符', 'contact_name', '联系人姓名不能为空且不超过50个字符');
        }

        $contactPhone = is_string($data['contact_phone'] ?? null) ? trim($data['contact_phone']) : '';
        if ($contactPhone === '' || mb_strlen($contactPhone) > 20) {
            throw $this->validationError('联系电话不能为空且不超过20个字符', 'contact_phone', '联系电话不能为空且不超过20个字符');
        }

        $visitNote = null;
        if (array_key_exists('visit_note', $data) && $data['visit_note'] !== null) {
            if (! is_string($data['visit_note'])) {
                throw $this->validationError('参观备注格式不正确', 'visit_note', '参观备注格式不正确');
            }
            $visitNote = trim($data['visit_note']);
            if (mb_strlen($visitNote) > 1000) {
                throw $this->validationError('参观备注不能超过1000个字符', 'visit_note', '参观备注不能超过1000个字符');
            }
            if ($visitNote === '') {
                $visitNote = null;
            }
        }

        return DB::transaction(function () use (
            $user,
            $slotId,
            $visitDate,
            $visitDateString,
            $partySize,
            $contactName,
            $contactPhone,
            $visitNote,
        ): array {
            // Unified lock order: system_settings id=1 FIRST, then visit_time_slots row.
            $settings = $this->systemSettingService->getRow(true);

            $slot = DB::table('visit_time_slots')
                ->where('id', $slotId)
                ->lockForUpdate()
                ->first();

            if (! $slot instanceof \stdClass || ! $this->dbBool($slot->is_enabled)) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '该参观时段已停用或不存在');
            }

            $today = Carbon::today();
            $maxDate = $today->copy()->addDays((int) $settings['advance_booking_days']);
            if ($visitDate->lt($today) || $visitDate->gt($maxDate)) {
                throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '日期不在允许预约范围内');
            }

            $isClosed = DB::table('visit_closed_dates')
                ->where('closed_date', $visitDateString)
                ->whereNull('deleted_at')
                ->exists();
            if ($isClosed) {
                throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '该日期为闭馆日，不可预约');
            }

            $maxPeople = (int) $settings['max_reservation_people'];
            if ($partySize > $maxPeople) {
                throw ApiException::fromCode(
                    ErrorCode::VALIDATION_FAILED,
                    '单次预约人数不能超过'.$maxPeople.'人',
                    ['errors' => ['party_size' => ['单次预约人数不能超过'.$maxPeople.'人']]],
                );
            }

            $duplicate = DB::table('visit_reservations')
                ->where('user_id', $user->id)
                ->where('visit_date', $visitDateString)
                ->where('time_slot_id', $slotId)
                ->whereIn('status', self::ACTIVE_STATUSES)
                ->exists();
            if ($duplicate) {
                throw ApiException::fromCode(ErrorCode::DUPLICATE_ACTIVE_BOOKING, '已存在有效预约，请勿重复提交');
            }

            $occupied = (int) DB::table('visit_reservations')
                ->where('time_slot_id', $slotId)
                ->where('visit_date', $visitDateString)
                ->whereIn('status', self::ACTIVE_STATUSES)
                ->sum('party_size');

            if ($occupied + $partySize > (int) $slot->capacity) {
                throw ApiException::fromCode(ErrorCode::INSUFFICIENT_QUOTA, '该时段剩余名额不足');
            }

            $reservationNo = $this->generateReservationNo();
            $now = now();

            $reservationId = DB::table('visit_reservations')->insertGetId([
                'reservation_no' => $reservationNo,
                'user_id' => $user->id,
                'time_slot_id' => $slotId,
                'visit_date' => $visitDateString,
                'slot_name' => $slot->name,
                'slot_start_time' => $slot->start_time,
                'slot_end_time' => $slot->end_time,
                'party_size' => $partySize,
                'contact_name' => $contactName,
                'contact_phone' => $contactPhone,
                'visit_note' => $visitNote,
                'status' => 'pending_review',
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return [
                'id' => (int) $reservationId,
                'reservation_no' => $reservationNo,
                'visit_date' => $visitDateString,
                'slot_name' => $slot->name,
                'slot_start_time' => $this->normalizeTime($slot->start_time),
                'slot_end_time' => $this->normalizeTime($slot->end_time),
                'party_size' => $partySize,
                'status' => 'pending_review',
                'status_label' => self::STATUS_LABELS['pending_review'],
                'occupied' => true,
            ];
        });
    }

    /**
     * U-VIS-05 我的参观预约列表
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function listUserReservations(User $user, array $filters = []): array
    {
        [$page, $pageSize] = $this->resolvePagination($filters);
        $statuses = $this->resolveStatusFilter($filters['status'] ?? null);

        $sortBy = isset($filters['sort_by']) ? (string) $filters['sort_by'] : 'created_at';
        if (! in_array($sortBy, ['visit_date', 'created_at'], true)) {
            throw $this->validationError('排序字段不合法', 'sort_by', '排序字段不合法');
        }

        $sortOrder = isset($filters['sort_order']) ? strtolower((string) $filters['sort_order']) : 'desc';
        if (! in_array($sortOrder, ['asc', 'desc'], true)) {
            throw $this->validationError('排序方向不合法', 'sort_order', '排序方向不合法');
        }

        $query = DB::table('visit_reservations')->where('user_id', $user->id);
        if ($statuses !== []) {
            $query->whereIn('status', $statuses);
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderBy($sortBy, $sortOrder)
            ->orderBy('id', $sortOrder)
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'reservation_no' => $row->reservation_no,
                'visit_date' => $this->normalizeDate($row->visit_date),
                'slot_name' => $row->slot_name,
                'slot_start_time' => $this->normalizeTime($row->slot_start_time),
                'slot_end_time' => $this->normalizeTime($row->slot_end_time),
                'party_size' => (int) $row->party_size,
                'contact_name' => $row->contact_name,
                'status' => $row->status,
                'status_label' => self::STATUS_LABELS[$row->status] ?? $row->status,
                'can_cancel' => $this->canCancelRow($row),
                'reviewed_at' => $this->formatTimestamp($row->reviewed_at),
                'cancelled_at' => $this->formatTimestamp($row->cancelled_at),
                'arrival_result' => $row->arrival_result,
                'actual_attendee_count' => $row->actual_attendee_count !== null ? (int) $row->actual_attendee_count : null,
            ];
        }

        return [
            'items' => $items,
            'pagination' => $this->paginationMeta($page, $pageSize, $total),
        ];
    }

    /**
     * U-VIS-06 获取预约详情
     *
     * @return array<string, mixed>
     */
    public function getUserReservation(User $user, int $id): array
    {
        $row = $this->findReservationWithAdminNames($id);
        if ($row === null) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
        }
        if ((int) $row->user_id !== (int) $user->id) {
            throw ApiException::fromCode(ErrorCode::RESOURCE_NOT_OWNED, '无权查看该预约');
        }

        $cancellation = null;
        if ($row->status === 'cancelled') {
            $cancellation = [
                'cancelled_by_type' => $row->cancelled_by_type,
                'cancelled_by_name' => $row->cancelled_by_type === 'admin' ? $row->cancelled_by_name : null,
                'cancelled_at' => $this->formatTimestamp($row->cancelled_at),
                'cancel_reason' => $row->cancel_reason,
            ];
        }

        $arrival = [
            'result' => $row->arrival_result,
            'result_label' => $row->arrival_result !== null ? (self::ARRIVAL_LABELS[$row->arrival_result] ?? $row->arrival_result) : null,
            'actual_attendee_count' => $row->actual_attendee_count !== null ? (int) $row->actual_attendee_count : null,
            'checked_in_at' => $this->formatTimestamp($row->checked_in_at),
            'checkin_note' => $row->checkin_note,
        ];

        $timeline = [];
        if ($row->created_at !== null) {
            $timeline[] = [
                'type' => 'submitted',
                'label' => '提交预约',
                'at' => $this->formatTimestamp($row->created_at),
            ];
        }
        if ($row->reviewed_at !== null) {
            $timeline[] = [
                'type' => $row->status === 'rejected' ? 'rejected' : 'approved',
                'label' => $row->status === 'rejected' ? '审核拒绝' : '审核通过',
                'at' => $this->formatTimestamp($row->reviewed_at),
            ];
        }
        if ($row->cancelled_at !== null) {
            $timeline[] = [
                'type' => 'cancelled',
                'label' => '取消预约',
                'at' => $this->formatTimestamp($row->cancelled_at),
            ];
        }
        if ($row->checked_in_at !== null) {
            $timeline[] = [
                'type' => 'checked_in',
                'label' => '到馆登记',
                'at' => $this->formatTimestamp($row->checked_in_at),
            ];
        }

        return [
            'id' => (int) $row->id,
            'reservation_no' => $row->reservation_no,
            'visit_date' => $this->normalizeDate($row->visit_date),
            'slot_name' => $row->slot_name,
            'slot_start_time' => $this->normalizeTime($row->slot_start_time),
            'slot_end_time' => $this->normalizeTime($row->slot_end_time),
            'party_size' => (int) $row->party_size,
            'contact_name' => $row->contact_name,
            'contact_phone' => $this->maskPhone($row->contact_phone),
            'visit_note' => $row->visit_note,
            'status' => $row->status,
            'status_label' => self::STATUS_LABELS[$row->status] ?? $row->status,
            'can_cancel' => $this->canCancelRow($row),
            'review' => [
                'reviewed_by_name' => $row->reviewed_by_name,
                'reviewed_at' => $this->formatTimestamp($row->reviewed_at),
                'review_note' => $row->review_note,
            ],
            'cancellation' => $cancellation,
            'arrival' => $arrival,
            'timeline' => $timeline,
        ];
    }

    /**
     * U-VIS-07 查询预约状态
     *
     * @return array<string, mixed>
     */
    public function getReservationStatus(User $user, int $id): array
    {
        $row = DB::table('visit_reservations')->where('id', $id)->first();
        if ($row === null) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
        }
        if ((int) $row->user_id !== (int) $user->id) {
            throw ApiException::fromCode(ErrorCode::RESOURCE_NOT_OWNED, '无权查看该预约');
        }

        return [
            'id' => (int) $row->id,
            'reservation_no' => $row->reservation_no,
            'status' => $row->status,
            'status_label' => self::STATUS_LABELS[$row->status] ?? $row->status,
            'can_cancel' => $this->canCancelRow($row),
            'reviewed_at' => $this->formatTimestamp($row->reviewed_at),
            'cancelled_at' => $this->formatTimestamp($row->cancelled_at),
            'arrival_result' => $row->arrival_result,
            'updated_at' => $this->formatTimestamp($row->updated_at),
        ];
    }

    /**
     * U-VIS-08 用户取消预约
     *
     * @return array<string, mixed>
     */
    public function cancelByUser(User $user, int $id, ?string $reason = null): array
    {
        $cancelReason = null;
        if ($reason !== null) {
            $cancelReason = trim($reason);
            if (mb_strlen($cancelReason) > 500) {
                throw $this->validationError('取消原因不能超过500个字符', 'cancel_reason', '取消原因不能超过500个字符');
            }
            if ($cancelReason === '') {
                $cancelReason = null;
            }
        }

        return DB::transaction(function () use ($user, $id, $cancelReason): array {
            $row = DB::table('visit_reservations')->where('id', $id)->lockForUpdate()->first();
            if ($row === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
            }
            if ((int) $row->user_id !== (int) $user->id) {
                throw ApiException::fromCode(ErrorCode::RESOURCE_NOT_OWNED, '无权操作该预约');
            }
            if (! in_array($row->status, self::ACTIVE_STATUSES, true)) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '当前预约状态不允许取消');
            }

            $visitStart = Carbon::parse($this->normalizeDate($row->visit_date).' '.$this->normalizeTime($row->slot_start_time));
            if ($visitStart->lte(now())) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '当前预约状态不允许取消');
            }

            $now = now();
            DB::table('visit_reservations')
                ->where('id', $id)
                ->update([
                    'status' => 'cancelled',
                    'cancelled_by_type' => 'user',
                    'cancelled_by_admin_id' => null,
                    'cancelled_at' => $now,
                    'cancel_reason' => $cancelReason,
                    'updated_at' => $now,
                ]);

            return [
                'id' => (int) $row->id,
                'status' => 'cancelled',
                'status_label' => self::STATUS_LABELS['cancelled'],
                'cancelled_at' => $this->formatTimestamp($now),
                'quota_released' => (int) $row->party_size,
            ];
        });
    }

    // ---------------------------------------------------------------------
    // A-VIS-01 ~ A-VIS-06
    // ---------------------------------------------------------------------

    /**
     * A-VIS-01 预约列表
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function listAdminReservations(array $filters = []): array
    {
        [$page, $pageSize] = $this->resolvePagination($filters);
        $statuses = $this->resolveStatusFilter($filters['status'] ?? null);

        $query = DB::table('visit_reservations');

        if ($statuses !== []) {
            $query->whereIn('status', $statuses);
        }

        $from = $this->parseOptionalFilterDate($filters['visit_date_from'] ?? null, 'visit_date_from');
        $to = $this->parseOptionalFilterDate($filters['visit_date_to'] ?? null, 'visit_date_to');
        if ($from !== null && $to !== null && $from > $to) {
            throw $this->validationError('开始日期不能晚于结束日期', 'visit_date_from', '开始日期不能晚于结束日期');
        }
        if ($from !== null) {
            $query->where('visit_date', '>=', $from);
        }
        if ($to !== null) {
            $query->where('visit_date', '<=', $to);
        }

        $keyword = isset($filters['keyword']) ? trim((string) $filters['keyword']) : '';
        if ($keyword !== '') {
            $query->where(function ($sub) use ($keyword): void {
                $like = '%'.$keyword.'%';
                $sub->where('reservation_no', 'like', $like)
                    ->orWhere('contact_name', 'like', $like)
                    ->orWhere('contact_phone', 'like', $like);
            });
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'reservation_no' => $row->reservation_no,
                'visit_date' => $this->normalizeDate($row->visit_date),
                'slot_name' => $row->slot_name,
                'slot_start_time' => $this->normalizeTime($row->slot_start_time),
                'slot_end_time' => $this->normalizeTime($row->slot_end_time),
                'party_size' => (int) $row->party_size,
                'contact_name' => $row->contact_name,
                'contact_phone' => $this->maskPhone($row->contact_phone),
                'status' => $row->status,
                'status_label' => self::STATUS_LABELS[$row->status] ?? $row->status,
                'reviewed_at' => $this->formatTimestamp($row->reviewed_at),
                'cancelled_at' => $this->formatTimestamp($row->cancelled_at),
                'arrival_result' => $row->arrival_result,
                'actual_attendee_count' => $row->actual_attendee_count !== null ? (int) $row->actual_attendee_count : null,
            ];
        }

        return [
            'items' => $items,
            'pagination' => $this->paginationMeta($page, $pageSize, $total),
        ];
    }

    /**
     * A-VIS-02 预约详情
     *
     * @return array<string, mixed>
     */
    public function getAdminReservation(int $id): array
    {
        $row = $this->findReservationWithAdminNames($id);
        if ($row === null) {
            throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
        }

        $cancellation = null;
        if ($row->status === 'cancelled') {
            $cancellation = [
                'cancelled_by_type' => $row->cancelled_by_type,
                'cancelled_by_name' => $row->cancelled_by_type === 'admin' ? $row->cancelled_by_name : null,
                'cancelled_at' => $this->formatTimestamp($row->cancelled_at),
                'cancel_reason' => $row->cancel_reason,
            ];
        }

        return [
            'id' => (int) $row->id,
            'reservation_no' => $row->reservation_no,
            'user_id' => (int) $row->user_id,
            'visit_date' => $this->normalizeDate($row->visit_date),
            'slot_name' => $row->slot_name,
            'slot_start_time' => $this->normalizeTime($row->slot_start_time),
            'slot_end_time' => $this->normalizeTime($row->slot_end_time),
            'party_size' => (int) $row->party_size,
            'contact_name' => $row->contact_name,
            'contact_phone' => $this->maskPhone($row->contact_phone),
            'visit_note' => $row->visit_note,
            'status' => $row->status,
            'status_label' => self::STATUS_LABELS[$row->status] ?? $row->status,
            'reviewed_by_name' => $row->reviewed_by_name,
            'reviewed_at' => $this->formatTimestamp($row->reviewed_at),
            'review_note' => $row->review_note,
            'cancellation' => $cancellation,
            'cancelled_at' => $this->formatTimestamp($row->cancelled_at),
            'cancel_reason' => $row->cancel_reason,
            'arrival_result' => $row->arrival_result,
            'arrival_result_label' => $row->arrival_result !== null ? (self::ARRIVAL_LABELS[$row->arrival_result] ?? $row->arrival_result) : null,
            'actual_attendee_count' => $row->actual_attendee_count !== null ? (int) $row->actual_attendee_count : null,
            'checked_in_by_name' => $row->checked_in_by_name,
            'checked_in_at' => $this->formatTimestamp($row->checked_in_at),
            'checkin_note' => $row->checkin_note,
            'created_at' => $this->formatTimestamp($row->created_at),
            'updated_at' => $this->formatTimestamp($row->updated_at),
        ];
    }

    /**
     * A-VIS-03 预约审核通过
     *
     * @return array<string, mixed>
     */
    public function approve(AdminUser $admin, int $id, ?string $note = null): array
    {
        $reviewNote = null;
        if ($note !== null) {
            $reviewNote = trim($note);
            if (mb_strlen($reviewNote) > 1000) {
                throw $this->validationError('审核意见不能超过1000个字符', 'review_note', '审核意见不能超过1000个字符');
            }
            if ($reviewNote === '') {
                $reviewNote = null;
            }
        }

        $result = DB::transaction(function () use ($admin, $id, $reviewNote): array {
            $row = DB::table('visit_reservations')->where('id', $id)->lockForUpdate()->first();
            if ($row === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
            }
            if ($row->status !== 'pending_review') {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '仅待审核预约可审核通过');
            }

            $now = now();
            DB::table('visit_reservations')
                ->where('id', $id)
                ->where('status', 'pending_review')
                ->update([
                    'status' => 'approved',
                    'reviewed_by' => $admin->id,
                    'reviewed_at' => $now,
                    'review_note' => $reviewNote,
                    'updated_at' => $now,
                ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_reservation',
                action: 'approve',
                summary: '审核通过参观预约',
                targetType: 'visit_reservation',
                targetId: $id,
                detail: [
                    'reservation_no' => $row->reservation_no,
                    'visit_date' => $this->normalizeDate($row->visit_date),
                    'status' => 'approved',
                    'review_note' => $reviewNote,
                ],
            );

            return [
                'user_id' => (int) $row->user_id,
                'reservation_no' => $row->reservation_no,
                'visit_date' => $this->normalizeDate($row->visit_date),
                'slot_name' => $row->slot_name,
                'data' => [
                    'id' => (int) $row->id,
                    'status' => 'approved',
                    'status_label' => self::STATUS_LABELS['approved'],
                    'reviewed_at' => $this->formatTimestamp($now),
                ],
            ];
        });

        // Notification is sent AFTER the core business transaction commits.
        $this->notifications->sendForReservation(
            userId: $result['user_id'],
            reservationId: $id,
            notificationType: 'reservation_approved',
            title: '参观预约审核通过',
            content: sprintf(
                '您预约的参观（编号 %s，%s %s）已审核通过，请按预约时间到馆。',
                $result['reservation_no'],
                $result['visit_date'],
                $result['slot_name'],
            ),
            dedupKey: 'visit_reservation:'.$id.':reservation_approved',
        );

        return $result['data'];
    }

    /**
     * A-VIS-04 预约审核拒绝
     *
     * @return array<string, mixed>
     */
    public function reject(AdminUser $admin, int $id, string $note): array
    {
        $reviewNote = trim($note);
        if ($reviewNote === '') {
            throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, '拒绝原因不能为空', [
                'errors' => ['review_note' => ['必填']],
            ]);
        }
        if (mb_strlen($reviewNote) > 1000) {
            throw $this->validationError('拒绝原因不能超过1000个字符', 'review_note', '拒绝原因不能超过1000个字符');
        }

        $result = DB::transaction(function () use ($admin, $id, $reviewNote): array {
            $row = DB::table('visit_reservations')->where('id', $id)->lockForUpdate()->first();
            if ($row === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
            }
            if ($row->status !== 'pending_review') {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '仅待审核预约可审核拒绝');
            }

            $now = now();
            DB::table('visit_reservations')
                ->where('id', $id)
                ->where('status', 'pending_review')
                ->update([
                    'status' => 'rejected',
                    'reviewed_by' => $admin->id,
                    'reviewed_at' => $now,
                    'review_note' => $reviewNote,
                    'updated_at' => $now,
                ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_reservation',
                action: 'reject',
                summary: '审核拒绝参观预约',
                targetType: 'visit_reservation',
                targetId: $id,
                detail: [
                    'reservation_no' => $row->reservation_no,
                    'visit_date' => $this->normalizeDate($row->visit_date),
                    'status' => 'rejected',
                    'review_note' => $reviewNote,
                    'quota_released' => (int) $row->party_size,
                ],
            );

            return [
                'user_id' => (int) $row->user_id,
                'reservation_no' => $row->reservation_no,
                'visit_date' => $this->normalizeDate($row->visit_date),
                'slot_name' => $row->slot_name,
                'data' => [
                    'id' => (int) $row->id,
                    'status' => 'rejected',
                    'status_label' => self::STATUS_LABELS['rejected'],
                    'quota_released' => (int) $row->party_size,
                ],
            ];
        });

        // Notification is sent AFTER the core business transaction commits.
        $this->notifications->sendForReservation(
            userId: $result['user_id'],
            reservationId: $id,
            notificationType: 'reservation_rejected',
            title: '参观预约审核未通过',
            content: sprintf(
                '您预约的参观（编号 %s，%s %s）未通过审核，原因：%s。',
                $result['reservation_no'],
                $result['visit_date'],
                $result['slot_name'],
                $reviewNote,
            ),
            dedupKey: 'visit_reservation:'.$id.':reservation_rejected',
        );

        return $result['data'];
    }

    /**
     * A-VIS-05 后台取消预约
     *
     * @return array<string, mixed>
     */
    public function cancelByAdmin(AdminUser $admin, int $id, string $reason): array
    {
        $cancelReason = trim($reason);
        if ($cancelReason === '') {
            throw $this->validationError('取消原因不能为空', 'cancel_reason', '取消原因不能为空');
        }
        if (mb_strlen($cancelReason) > 1000) {
            throw $this->validationError('取消原因不能超过1000个字符', 'cancel_reason', '取消原因不能超过1000个字符');
        }

        return DB::transaction(function () use ($admin, $id, $cancelReason): array {
            $row = DB::table('visit_reservations')->where('id', $id)->lockForUpdate()->first();
            if ($row === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
            }
            if (! in_array($row->status, self::ACTIVE_STATUSES, true)) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '当前预约状态不可取消');
            }

            $now = now();
            DB::table('visit_reservations')
                ->where('id', $id)
                ->whereIn('status', self::ACTIVE_STATUSES)
                ->update([
                    'status' => 'cancelled',
                    'cancelled_by_type' => 'admin',
                    'cancelled_by_admin_id' => $admin->id,
                    'cancelled_at' => $now,
                    'cancel_reason' => $cancelReason,
                    'updated_at' => $now,
                ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_reservation',
                action: 'cancel',
                summary: '后台取消参观预约',
                targetType: 'visit_reservation',
                targetId: $id,
                detail: [
                    'reservation_no' => $row->reservation_no,
                    'visit_date' => $this->normalizeDate($row->visit_date),
                    'previous_status' => $row->status,
                    'status' => 'cancelled',
                    'cancel_reason' => $cancelReason,
                    'quota_released' => (int) $row->party_size,
                ],
            );

            return [
                'id' => (int) $row->id,
                'status' => 'cancelled',
                'status_label' => self::STATUS_LABELS['cancelled'],
                'cancelled_by' => 'admin',
                'quota_released' => (int) $row->party_size,
            ];
        });
    }

    /**
     * A-VIS-06 人工到馆登记
     *
     * @return array<string, mixed>
     */
    public function checkIn(AdminUser $admin, int $id, int $actualVisitors, ?string $note = null): array
    {
        $checkinNote = null;
        if ($note !== null) {
            $checkinNote = trim($note);
            if (mb_strlen($checkinNote) > 1000) {
                throw $this->validationError('到馆备注不能超过1000个字符', 'checkin_note', '到馆备注不能超过1000个字符');
            }
            if ($checkinNote === '') {
                $checkinNote = null;
            }
        }

        if ($actualVisitors < 0) {
            throw ApiException::fromCode(ErrorCode::INVALID_ARRIVAL_COUNT, '实际到馆人数必须在1至预约人数之间');
        }

        return DB::transaction(function () use ($admin, $id, $actualVisitors, $checkinNote): array {
            $row = DB::table('visit_reservations')->where('id', $id)->lockForUpdate()->first();
            if ($row === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '预约不存在');
            }
            if ($row->status !== 'approved') {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '当前预约状态不允许到馆登记');
            }

            $partySize = (int) $row->party_size;
            if ($actualVisitors === 0) {
                $arrivalResult = 'no_show';
            } elseif ($actualVisitors >= 1 && $actualVisitors <= $partySize) {
                $arrivalResult = 'attended';
            } else {
                throw ApiException::fromCode(ErrorCode::INVALID_ARRIVAL_COUNT, '实际到馆人数必须在1至预约人数之间');
            }

            $now = now();
            DB::table('visit_reservations')
                ->where('id', $id)
                ->where('status', 'approved')
                ->update([
                    'status' => 'completed',
                    'arrival_result' => $arrivalResult,
                    'actual_attendee_count' => $actualVisitors,
                    'checked_in_by' => $admin->id,
                    'checked_in_at' => $now,
                    'checkin_note' => $checkinNote,
                    'updated_at' => $now,
                ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_reservation',
                action: 'arrival_check',
                summary: '人工到馆登记',
                targetType: 'visit_reservation',
                targetId: $id,
                detail: [
                    'reservation_no' => $row->reservation_no,
                    'visit_date' => $this->normalizeDate($row->visit_date),
                    'arrival_result' => $arrivalResult,
                    'actual_attendee_count' => $actualVisitors,
                    'party_size' => $partySize,
                    'checkin_note' => $checkinNote,
                ],
            );

            return [
                'id' => (int) $row->id,
                'status' => 'completed',
                'status_label' => self::STATUS_LABELS['completed'],
                'arrival_result' => $arrivalResult,
                'arrival_result_label' => self::ARRIVAL_LABELS[$arrivalResult] ?? $arrivalResult,
                'actual_attendee_count' => $actualVisitors,
                'party_size' => $partySize,
            ];
        });
    }

    // ---------------------------------------------------------------------
    // A-VIS-07 ~ A-VIS-10
    // ---------------------------------------------------------------------

    /**
     * A-VIS-07 参观时间段列表
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function listTimeSlots(array $filters = []): array
    {
        [$page, $pageSize] = $this->resolvePagination($filters);

        $query = DB::table('visit_time_slots');

        if (array_key_exists('is_enabled', $filters) && $filters['is_enabled'] !== null && $filters['is_enabled'] !== '') {
            $enabled = $this->parseBoolFilter($filters['is_enabled'], 'is_enabled');
            $query->where('is_enabled', $enabled);
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderBy('sort_order')
            ->orderBy('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'name' => $row->name,
                'start_time' => $this->normalizeTime($row->start_time),
                'end_time' => $this->normalizeTime($row->end_time),
                'capacity' => (int) $row->capacity,
                'description' => $row->description,
                'sort_order' => (int) $row->sort_order,
                'is_enabled' => $this->dbBool($row->is_enabled),
            ];
        }

        return [
            'items' => $items,
            'pagination' => $this->paginationMeta($page, $pageSize, $total),
        ];
    }

    /**
     * A-VIS-08 新增参观时间段
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createTimeSlot(AdminUser $admin, array $data): array
    {
        $name = is_string($data['name'] ?? null) ? trim($data['name']) : '';
        if ($name === '' || mb_strlen($name) > 50) {
            throw $this->validationError('时段名称不能为空且不超过50个字符', 'name', '时段名称不能为空且不超过50个字符');
        }

        $startTime = $this->validateTimeField($data['start_time'] ?? null, 'start_time');
        $endTime = $this->validateTimeField($data['end_time'] ?? null, 'end_time');
        if ($startTime >= $endTime) {
            throw $this->validationError('开始时间必须早于结束时间', 'start_time', '开始时间必须早于结束时间');
        }

        $capacity = $this->parseInteger($data['capacity'] ?? null);
        if ($capacity === null || $capacity <= 0) {
            throw $this->validationError('每日容量必须为正整数', 'capacity', '每日容量必须为正整数');
        }

        $description = null;
        if (array_key_exists('description', $data) && $data['description'] !== null) {
            if (! is_string($data['description'])) {
                throw $this->validationError('时段说明格式不正确', 'description', '时段说明格式不正确');
            }
            $description = trim($data['description']);
            if (mb_strlen($description) > 255) {
                throw $this->validationError('时段说明不能超过255个字符', 'description', '时段说明不能超过255个字符');
            }
            if ($description === '') {
                $description = null;
            }
        }

        $sortOrder = 0;
        if (array_key_exists('sort_order', $data) && $data['sort_order'] !== null && $data['sort_order'] !== '') {
            $parsedSortOrder = $this->parseInteger($data['sort_order']);
            if ($parsedSortOrder === null || $parsedSortOrder < 0) {
                throw $this->validationError('排序值必须为非负整数', 'sort_order', '排序值必须为非负整数');
            }
            $sortOrder = $parsedSortOrder;
        }

        $isEnabled = true;
        if (array_key_exists('is_enabled', $data) && $data['is_enabled'] !== null) {
            $isEnabled = $this->parseBoolFilter($data['is_enabled'], 'is_enabled');
        }

        return DB::transaction(function () use (
            $admin,
            $name,
            $startTime,
            $endTime,
            $capacity,
            $description,
            $sortOrder,
            $isEnabled,
        ): array {
            // Unified lock order: system_settings id=1 FIRST.
            $this->systemSettingService->getRow(true);

            $now = now();
            $id = DB::table('visit_time_slots')->insertGetId([
                'name' => $name,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'capacity' => $capacity,
                'description' => $description,
                'sort_order' => $sortOrder,
                'is_enabled' => $isEnabled,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_time_slot',
                action: 'create',
                summary: '新增参观时间段',
                targetType: 'visit_time_slot',
                targetId: (int) $id,
                detail: [
                    'name' => $name,
                    'start_time' => $startTime,
                    'end_time' => $endTime,
                    'capacity' => $capacity,
                    'description' => $description,
                    'sort_order' => $sortOrder,
                    'is_enabled' => $isEnabled,
                ],
            );

            return [
                'id' => (int) $id,
                'name' => $name,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'capacity' => $capacity,
                'description' => $description,
                'sort_order' => $sortOrder,
                'is_enabled' => $isEnabled,
            ];
        });
    }

    /**
     * A-VIS-09 修改参观时间段
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function updateTimeSlot(AdminUser $admin, int $id, array $data): array
    {
        if (array_key_exists('is_enabled', $data)) {
            throw $this->validationError('启停状态请通过启停接口修改', 'is_enabled', '不得提交启停状态');
        }

        $allowedFields = ['name', 'start_time', 'end_time', 'capacity', 'description', 'sort_order'];
        $submitted = array_values(array_intersect($allowedFields, array_keys($data)));
        if ($submitted === []) {
            throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, '至少需要提交一项修改内容');
        }

        $name = null;
        if (array_key_exists('name', $data)) {
            $name = is_string($data['name']) ? trim($data['name']) : '';
            if ($name === '' || mb_strlen($name) > 50) {
                throw $this->validationError('时段名称不能为空且不超过50个字符', 'name', '时段名称不能为空且不超过50个字符');
            }
        }

        $startTime = null;
        if (array_key_exists('start_time', $data)) {
            $startTime = $this->validateTimeField($data['start_time'], 'start_time');
        }

        $endTime = null;
        if (array_key_exists('end_time', $data)) {
            $endTime = $this->validateTimeField($data['end_time'], 'end_time');
        }

        $capacity = null;
        if (array_key_exists('capacity', $data)) {
            $capacity = $this->parseInteger($data['capacity']);
            if ($capacity === null || $capacity <= 0) {
                throw $this->validationError('每日容量必须为正整数', 'capacity', '每日容量必须为正整数');
            }
        }

        $descriptionProvided = array_key_exists('description', $data);
        $description = null;
        if ($descriptionProvided && $data['description'] !== null) {
            if (! is_string($data['description'])) {
                throw $this->validationError('时段说明格式不正确', 'description', '时段说明格式不正确');
            }
            $description = trim($data['description']);
            if (mb_strlen($description) > 255) {
                throw $this->validationError('时段说明不能超过255个字符', 'description', '时段说明不能超过255个字符');
            }
            if ($description === '') {
                $description = null;
            }
        }

        $sortOrder = null;
        if (array_key_exists('sort_order', $data)) {
            $sortOrder = $this->parseInteger($data['sort_order']);
            if ($sortOrder === null || $sortOrder < 0) {
                throw $this->validationError('排序值必须为非负整数', 'sort_order', '排序值必须为非负整数');
            }
        }

        return DB::transaction(function () use (
            $admin,
            $id,
            $name,
            $startTime,
            $endTime,
            $capacity,
            $descriptionProvided,
            $description,
            $sortOrder,
        ): array {
            // Unified lock order: system_settings id=1 FIRST, then the target slot row.
            $this->systemSettingService->getRow(true);

            $slot = DB::table('visit_time_slots')
                ->where('id', $id)
                ->lockForUpdate()
                ->first();

            if ($slot === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '时间段不存在');
            }

            $newName = $name ?? $slot->name;
            $newStartTime = $startTime ?? $this->normalizeTime($slot->start_time);
            $newEndTime = $endTime ?? $this->normalizeTime($slot->end_time);
            $newCapacity = $capacity ?? (int) $slot->capacity;
            $newDescription = $descriptionProvided ? $description : $slot->description;
            $newSortOrder = $sortOrder ?? (int) $slot->sort_order;

            if ($newStartTime >= $newEndTime) {
                throw $this->validationError('开始时间必须早于结束时间', 'start_time', '开始时间必须早于结束时间');
            }

            if ($capacity !== null) {
                $dailyOccupied = DB::table('visit_reservations')
                    ->select('visit_date', DB::raw('SUM(party_size) as occupied'))
                    ->where('time_slot_id', $id)
                    ->where('visit_date', '>=', Carbon::today()->toDateString())
                    ->whereIn('status', self::ACTIVE_STATUSES)
                    ->groupBy('visit_date')
                    ->get();

                $maxOccupied = 0;
                foreach ($dailyOccupied as $day) {
                    $maxOccupied = max($maxOccupied, (int) $day->occupied);
                }

                if ($newCapacity < $maxOccupied) {
                    throw ApiException::fromCode(
                        ErrorCode::SLOT_CAPACITY_BELOW_OCCUPIED,
                        '新容量不能低于未来日期已有有效预约人数',
                        [
                            'max_occupied' => $maxOccupied,
                            'new_capacity' => $newCapacity,
                        ],
                    );
                }
            }

            $now = now();
            DB::table('visit_time_slots')
                ->where('id', $id)
                ->update([
                    'name' => $newName,
                    'start_time' => $newStartTime,
                    'end_time' => $newEndTime,
                    'capacity' => $newCapacity,
                    'description' => $newDescription,
                    'sort_order' => $newSortOrder,
                    'updated_at' => $now,
                ]);

            $changes = [];
            if ((string) $slot->name !== (string) $newName) {
                $changes['name'] = ['from' => $slot->name, 'to' => $newName];
            }
            if ($this->normalizeTime($slot->start_time) !== $newStartTime) {
                $changes['start_time'] = ['from' => $this->normalizeTime($slot->start_time), 'to' => $newStartTime];
            }
            if ($this->normalizeTime($slot->end_time) !== $newEndTime) {
                $changes['end_time'] = ['from' => $this->normalizeTime($slot->end_time), 'to' => $newEndTime];
            }
            if ((int) $slot->capacity !== $newCapacity) {
                $changes['capacity'] = ['from' => (int) $slot->capacity, 'to' => $newCapacity];
            }
            if ((string) ($slot->description ?? '') !== (string) ($newDescription ?? '')) {
                $changes['description'] = ['from' => $slot->description, 'to' => $newDescription];
            }
            if ((int) $slot->sort_order !== $newSortOrder) {
                $changes['sort_order'] = ['from' => (int) $slot->sort_order, 'to' => $newSortOrder];
            }

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_time_slot',
                action: 'update',
                summary: '修改参观时间段',
                targetType: 'visit_time_slot',
                targetId: $id,
                detail: [
                    'changes' => $changes,
                ],
            );

            return [
                'id' => (int) $id,
                'name' => $newName,
                'start_time' => $newStartTime,
                'end_time' => $newEndTime,
                'capacity' => $newCapacity,
                'description' => $newDescription,
                'sort_order' => $newSortOrder,
                'updated' => true,
            ];
        });
    }

    /**
     * A-VIS-10 启用或停用参观时间段
     *
     * @return array<string, mixed>
     */
    public function updateTimeSlotStatus(AdminUser $admin, int $id, bool $isEnabled): array
    {
        return DB::transaction(function () use ($admin, $id, $isEnabled): array {
            // Unified lock order: system_settings id=1 FIRST, then the target slot row.
            $this->systemSettingService->getRow(true);

            $slot = DB::table('visit_time_slots')
                ->where('id', $id)
                ->lockForUpdate()
                ->first();

            if ($slot === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '时间段不存在');
            }

            $now = now();
            DB::table('visit_time_slots')
                ->where('id', $id)
                ->update([
                    'is_enabled' => $isEnabled,
                    'updated_at' => $now,
                ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_time_slot',
                action: 'update_status',
                summary: $isEnabled ? '启用参观时间段' : '停用参观时间段',
                targetType: 'visit_time_slot',
                targetId: $id,
                detail: [
                    'name' => $slot->name,
                    'is_enabled' => ['from' => $this->dbBool($slot->is_enabled), 'to' => $isEnabled],
                ],
            );

            return [
                'id' => (int) $id,
                'is_enabled' => $isEnabled,
            ];
        });
    }

    // ---------------------------------------------------------------------
    // A-VIS-11 ~ A-VIS-13
    // ---------------------------------------------------------------------

    /**
     * A-VIS-11 特殊闭馆日期列表
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function listClosedDates(array $filters = []): array
    {
        [$page, $pageSize] = $this->resolvePagination($filters);

        $query = DB::table('visit_closed_dates');

        $includeDeleted = false;
        if (array_key_exists('include_deleted', $filters) && $filters['include_deleted'] !== null && $filters['include_deleted'] !== '') {
            $includeDeleted = $this->parseBoolFilter($filters['include_deleted'], 'include_deleted');
        }
        if (! $includeDeleted) {
            $query->whereNull('deleted_at');
        }

        $from = $this->parseOptionalFilterDate($filters['date_from'] ?? null, 'date_from');
        $to = $this->parseOptionalFilterDate($filters['date_to'] ?? null, 'date_to');
        if ($from !== null && $to !== null && $from > $to) {
            throw $this->validationError('开始日期不能晚于结束日期', 'date_from', '开始日期不能晚于结束日期');
        }
        if ($from !== null) {
            $query->where('closed_date', '>=', $from);
        }
        if ($to !== null) {
            $query->where('closed_date', '<=', $to);
        }

        $total = (clone $query)->count();

        $rows = $query
            ->orderByDesc('closed_date')
            ->orderByDesc('id')
            ->forPage($page, $pageSize)
            ->get();

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'closed_date' => $this->normalizeDate($row->closed_date),
                'reason' => $row->reason,
                'created_at' => $this->formatTimestamp($row->created_at),
                'deleted_at' => $this->formatTimestamp($row->deleted_at),
            ];
        }

        return [
            'items' => $items,
            'pagination' => $this->paginationMeta($page, $pageSize, $total),
        ];
    }

    /**
     * A-VIS-12 新增特殊闭馆日期
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createClosedDate(AdminUser $admin, array $data): array
    {
        $closedDateInput = is_string($data['closed_date'] ?? null) ? trim($data['closed_date']) : '';
        $closedDate = $this->parseDateStrict($closedDateInput);
        if ($closedDate === null) {
            throw $this->validationError('闭馆日期格式不正确', 'closed_date', '日期格式不正确');
        }
        if ($closedDate->lt(Carbon::today())) {
            throw ApiException::fromCode(ErrorCode::INVALID_TIME_WINDOW, '闭馆日期不得早于今天');
        }
        $closedDateString = $closedDate->toDateString();

        $reason = is_string($data['reason'] ?? null) ? trim($data['reason']) : '';
        if ($reason === '' || mb_strlen($reason) > 255) {
            throw $this->validationError('闭馆原因不能为空且不超过255个字符', 'reason', '闭馆原因不能为空且不超过255个字符');
        }

        return DB::transaction(function () use ($admin, $closedDateString, $reason): array {
            // Unified lock order: system_settings id=1 FIRST, then all visit_time_slots by id ASC.
            $this->systemSettingService->getRow(true);
            $this->lockAllTimeSlots();

            $duplicate = DB::table('visit_closed_dates')
                ->where('closed_date', $closedDateString)
                ->whereNull('deleted_at')
                ->exists();
            if ($duplicate) {
                throw ApiException::fromCode(ErrorCode::CONFLICT_STATE_OR_UNIQUE, '该日期已设置为闭馆日期');
            }

            if ($this->hasActiveReservationsOnDate($closedDateString)) {
                throw ApiException::fromCode(
                    ErrorCode::CLOSED_DATE_HAS_ACTIVE_RESERVATIONS,
                    '该日期存在有效预约，不能新增为闭馆日期',
                    ['visit_date' => $closedDateString],
                );
            }

            $now = now();
            $id = DB::table('visit_closed_dates')->insertGetId([
                'closed_date' => $closedDateString,
                'reason' => $reason,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_closed_date',
                action: 'create',
                summary: '新增特殊闭馆日期',
                targetType: 'visit_closed_date',
                targetId: (int) $id,
                detail: [
                    'closed_date' => $closedDateString,
                    'reason' => $reason,
                ],
            );

            return [
                'id' => (int) $id,
                'closed_date' => $closedDateString,
                'reason' => $reason,
            ];
        });
    }

    /**
     * A-VIS-13 删除特殊闭馆日期（软删除）
     *
     * @return array<string, mixed>
     */
    public function deleteClosedDate(AdminUser $admin, int $id): array
    {
        return DB::transaction(function () use ($admin, $id): array {
            // Unified lock order: system_settings id=1 FIRST, then all visit_time_slots by id ASC.
            $this->systemSettingService->getRow(true);
            $this->lockAllTimeSlots();

            $row = DB::table('visit_closed_dates')->where('id', $id)->lockForUpdate()->first();
            if ($row === null) {
                throw ApiException::fromCode(ErrorCode::NOT_FOUND, '闭馆日期记录不存在');
            }

            $closedDateString = $this->normalizeDate($row->closed_date);

            if ($row->deleted_at !== null) {
                return [
                    'id' => (int) $row->id,
                    'closed_date' => $closedDateString,
                    'deleted' => true,
                ];
            }

            if ($this->hasActiveReservationsOnDate($closedDateString)) {
                throw ApiException::fromCode(
                    ErrorCode::CLOSED_DATE_HAS_ACTIVE_RESERVATIONS,
                    '该日期存在有效预约，不能解除闭馆日期',
                    ['visit_date' => $closedDateString],
                );
            }

            $now = now();
            DB::table('visit_closed_dates')
                ->where('id', $id)
                ->whereNull('deleted_at')
                ->update([
                    'deleted_at' => $now,
                    'updated_at' => $now,
                ]);

            $this->operationLogs->recordBusinessOperation(
                admin: $admin,
                module: 'visit_closed_date',
                action: 'delete',
                summary: '删除特殊闭馆日期',
                targetType: 'visit_closed_date',
                targetId: $id,
                detail: [
                    'closed_date' => $closedDateString,
                    'reason' => $row->reason,
                ],
            );

            return [
                'id' => (int) $row->id,
                'closed_date' => $closedDateString,
                'deleted' => true,
            ];
        });
    }

    // ---------------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------------

    private function lockAllTimeSlots(): void
    {
        DB::table('visit_time_slots')
            ->orderBy('id')
            ->lockForUpdate()
            ->get(['id']);
    }

    private function hasActiveReservationsOnDate(string $date): bool
    {
        return DB::table('visit_reservations')
            ->where('visit_date', $date)
            ->whereIn('status', self::ACTIVE_STATUSES)
            ->exists();
    }

    private function generateReservationNo(): string
    {
        $prefix = 'RES-'.now()->format('Ymd').'-';
        $sequence = DB::table('visit_reservations')
            ->where('reservation_no', 'like', $prefix.'%')
            ->count() + 1;

        do {
            $candidate = $prefix.$sequence;
            $exists = DB::table('visit_reservations')
                ->where('reservation_no', $candidate)
                ->exists();
            if (! $exists) {
                return $candidate;
            }
            $sequence++;
        } while (true);
    }

    private function findReservationWithAdminNames(int $id): ?object
    {
        return DB::table('visit_reservations as r')
            ->leftJoin('admin_users as reviewer', 'reviewer.id', '=', 'r.reviewed_by')
            ->leftJoin('admin_users as canceller', 'canceller.id', '=', 'r.cancelled_by_admin_id')
            ->leftJoin('admin_users as checker', 'checker.id', '=', 'r.checked_in_by')
            ->select([
                'r.*',
                'reviewer.name as reviewed_by_name',
                'canceller.name as cancelled_by_name',
                'checker.name as checked_in_by_name',
            ])
            ->where('r.id', $id)
            ->first();
    }

    private function canCancelRow(object $row): bool
    {
        if (! in_array($row->status, self::ACTIVE_STATUSES, true)) {
            return false;
        }

        $visitStart = Carbon::parse($this->normalizeDate($row->visit_date).' '.$this->normalizeTime($row->slot_start_time));

        return $visitStart->gt(now());
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array{0: int, 1: int}
     */
    private function resolvePagination(array $filters): array
    {
        $page = $this->parseInteger($filters['page'] ?? 1);
        if ($page === null || $page < 1) {
            throw $this->validationError('分页参数不合法', 'page', '分页参数不合法');
        }

        $pageSize = $this->parseInteger($filters['page_size'] ?? 20);
        if ($pageSize === null || $pageSize < 1 || $pageSize > 100) {
            throw $this->validationError('分页参数不合法', 'page_size', '分页参数不合法');
        }

        return [$page, $pageSize];
    }

    /**
     * @return array{page: int, page_size: int, total: int, total_pages: int, has_more: bool}
     */
    private function paginationMeta(int $page, int $pageSize, int $total): array
    {
        $totalPages = $total > 0 ? (int) ceil($total / $pageSize) : 0;

        return [
            'page' => $page,
            'page_size' => $pageSize,
            'total' => $total,
            'total_pages' => $totalPages,
            'has_more' => $page < $totalPages,
        ];
    }

    /**
     * @return list<string>
     */
    private function resolveStatusFilter(mixed $status): array
    {
        if ($status === null || $status === '' || $status === []) {
            return [];
        }

        $values = is_array($status) ? $status : explode(',', (string) $status);
        $result = [];
        foreach ($values as $value) {
            $trimmed = trim((string) $value);
            if ($trimmed === '') {
                continue;
            }
            if (! in_array($trimmed, self::ALL_STATUSES, true)) {
                throw $this->validationError('预约状态参数不合法', 'status', '预约状态参数不合法');
            }
            $result[] = $trimmed;
        }

        return array_values(array_unique($result));
    }

    private function parseOptionalFilterDate(mixed $value, string $field): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (! is_string($value)) {
            throw $this->validationError('日期格式不正确', $field, '日期格式不正确');
        }
        $parsed = $this->parseDateStrict(trim($value));
        if ($parsed === null) {
            throw $this->validationError('日期格式不正确', $field, '日期格式不正确');
        }

        return $parsed->toDateString();
    }

    private function parseDateStrict(string $value): ?Carbon
    {
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return null;
        }
        [$year, $month, $day] = array_map('intval', explode('-', $value));
        if (! checkdate($month, $day, $year)) {
            return null;
        }

        return Carbon::create($year, $month, $day, 0, 0, 0);
    }

    private function validateTimeField(mixed $value, string $field): string
    {
        if (! is_string($value) || ! preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/', trim($value))) {
            throw $this->validationError('时间格式必须为HH:mm:ss', $field, '时间格式必须为HH:mm:ss');
        }

        return trim($value);
    }

    private function parseInteger(mixed $value): ?int
    {
        if (is_int($value)) {
            return $value;
        }
        if (is_float($value) && floor($value) === $value) {
            return (int) $value;
        }
        if (is_string($value) && preg_match('/^-?\d+$/', trim($value))) {
            return (int) trim($value);
        }

        return null;
    }

    private function parseBoolFilter(mixed $value, string $field): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if ($value === 1 || $value === '1' || $value === 'true') {
            return true;
        }
        if ($value === 0 || $value === '0' || $value === 'false') {
            return false;
        }

        throw $this->validationError('布尔参数不合法', $field, '布尔参数不合法');
    }

    private function dbBool(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value)) {
            return $value !== 0;
        }
        if (is_string($value)) {
            return in_array(strtolower($value), ['1', 't', 'true', 'y', 'yes', 'on'], true);
        }

        return (bool) $value;
    }

    private function normalizeDate(mixed $value): string
    {
        if ($value instanceof \DateTimeInterface) {
            return $value->format('Y-m-d');
        }

        return Carbon::parse((string) $value)->toDateString();
    }

    private function normalizeTime(mixed $value): string
    {
        if ($value === null) {
            return '';
        }
        $string = (string) $value;
        if (preg_match('/^(\d{2}:\d{2}:\d{2})/', $string, $matches)) {
            return $matches[1];
        }

        return $string;
    }

    private function formatTimestamp(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if ($value instanceof \DateTimeInterface) {
            return Carbon::instance($value)->toIso8601String();
        }

        return Carbon::parse((string) $value)->toIso8601String();
    }

    private function maskPhone(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }
        $length = mb_strlen($phone);
        if ($length <= 4) {
            return str_repeat('*', $length);
        }
        if ($length <= 7) {
            return mb_substr($phone, 0, 1).'****'.mb_substr($phone, -2);
        }

        return mb_substr($phone, 0, 3).'****'.mb_substr($phone, -4);
    }

    private function validationError(string $message, string $field, string $error): ApiException
    {
        return ApiException::fromCode(ErrorCode::VALIDATION_FAILED, $message, [
            'errors' => [$field => [$error]],
        ]);
    }
}
