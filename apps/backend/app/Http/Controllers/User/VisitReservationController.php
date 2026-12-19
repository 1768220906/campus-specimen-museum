<?php

namespace App\Http\Controllers\User;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\IdempotencyService;
use App\Services\VisitReservationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VisitReservationController extends Controller
{
    /**
     * U-VIS-01 获取预约规则
     * GET /api/v1/visit/rules (public, no permission)
     */
    public function rules(Request $request, VisitReservationService $service): JsonResponse
    {
        return $this->ok($request, $service->getRules());
    }

    /**
     * U-VIS-02 获取可预约日期
     * GET /api/v1/visit/available-dates (public, no permission)
     */
    public function availableDates(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'days' => ['nullable', 'integer', 'between:1,31'],
        ]);

        $from = $validated['from'] ?? null;
        $days = isset($validated['days']) ? (int) $validated['days'] : null;

        return $this->ok($request, $service->getAvailableDates($from, $days));
    }

    /**
     * U-VIS-03 获取指定日期可预约时段与剩余名额
     * GET /api/v1/visit/time-slots (public, no permission)
     */
    public function timeSlots(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
        ]);

        return $this->ok($request, $service->getTimeSlots($validated['date']));
    }

    /**
     * U-VIS-04 提交参观预约
     * POST /api/v1/visit/reservations (login required, self only; optional Idempotency-Key)
     */
    public function store(
        Request $request,
        VisitReservationService $service,
        IdempotencyService $idempotency,
    ): JsonResponse {
        $validated = $request->validate([
            'time_slot_id' => ['required', 'integer', 'min:1'],
            'visit_date' => ['required', 'date_format:Y-m-d'],
            'party_size' => ['required', 'integer', 'min:1'],
            'contact_name' => ['required', 'string', 'max:50'],
            'contact_phone' => ['required', 'string', 'max:20'],
            'visit_note' => ['nullable', 'string', 'max:1000'],
        ]);

        /** @var User $user */
        $user = $request->user();

        return $idempotency->execute(
            request: $request,
            actorType: 'user',
            actorId: $user->id,
            callback: fn (): JsonResponse => $this->ok($request, $service->submit($user, $validated)),
        );
    }

    /**
     * U-VIS-05 我的参观预约列表
     * GET /api/v1/user/reservations (login required, self only)
     */
    public function index(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
            'sort_by' => ['nullable', 'in:visit_date,created_at'],
            'sort_order' => ['nullable', 'in:asc,desc'],
        ]);

        $filters = array_filter(
            $validated,
            static fn (mixed $value): bool => $value !== null && $value !== '',
        );

        /** @var User $user */
        $user = $request->user();

        return $this->ok($request, $service->listUserReservations($user, $filters));
    }

    /**
     * U-VIS-06 获取预约详情
     * GET /api/v1/visit/reservations/{id} (login required, self only; 40401/40302)
     */
    public function show(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return $this->ok($request, $service->getUserReservation($user, $id));
    }

    /**
     * U-VIS-07 查询预约状态
     * GET /api/v1/user/reservations/{id}/status (login required, self only; 40401/40302)
     */
    public function status(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return $this->ok($request, $service->getReservationStatus($user, $id));
    }

    /**
     * U-VIS-08 用户取消预约
     * POST /api/v1/visit/reservations/{id}/cancel (login required, self only; 40401/40302)
     */
    public function cancel(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'cancel_reason' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var User $user */
        $user = $request->user();

        return $this->ok(
            $request,
            $service->cancelByUser($user, $id, $validated['cancel_reason'] ?? null),
        );
    }

    private function ok(Request $request, mixed $data): JsonResponse
    {
        return response()->json([
            'code' => 200,
            'message' => '获取成功',
            'data' => $data,
            'request_id' => $request->attributes->get('request_id'),
        ]);
    }
}
