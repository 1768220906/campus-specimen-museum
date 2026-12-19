<?php

namespace App\Http\Controllers\Admin;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\AdminUser;
use App\Services\VisitReservationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VisitReservationController extends Controller
{
    /**
     * A-VIS-01 预约列表
     * GET /api/v1/admin/visit-reservations (visit_reservation.view)
     */
    public function index(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string'],
            'visit_date_from' => ['nullable', 'date_format:Y-m-d'],
            'visit_date_to' => ['nullable', 'date_format:Y-m-d'],
            'keyword' => ['nullable', 'string'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
        ]);

        $filters = array_filter(
            $validated,
            static fn (mixed $value): bool => $value !== null && $value !== '',
        );

        return $this->ok($request, $service->listAdminReservations($filters));
    }

    /**
     * A-VIS-02 预约详情
     * GET /api/v1/admin/visit-reservations/{id} (visit_reservation.view)
     */
    public function show(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        return $this->ok($request, $service->getAdminReservation($id));
    }

    /**
     * A-VIS-03 预约审核通过
     * POST /api/v1/admin/visit-reservations/{id}/approve (visit_reservation.review)
     */
    public function approve(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'review_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $admin = $this->admin($request);

        return $this->ok(
            $request,
            $service->approve($admin, $id, $validated['review_note'] ?? null),
        );
    }

    /**
     * A-VIS-04 预约审核拒绝
     * POST /api/v1/admin/visit-reservations/{id}/reject (visit_reservation.review)
     */
    public function reject(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'review_note' => ['required', 'string', 'min:1', 'max:1000'],
        ]);

        $admin = $this->admin($request);

        return $this->ok($request, $service->reject($admin, $id, $validated['review_note']));
    }

    /**
     * A-VIS-05 后台取消预约
     * POST /api/v1/admin/visit-reservations/{id}/cancel (visit_reservation.cancel)
     */
    public function cancel(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'cancel_reason' => ['required', 'string', 'min:1', 'max:1000'],
        ]);

        $admin = $this->admin($request);

        return $this->ok($request, $service->cancelByAdmin($admin, $id, $validated['cancel_reason']));
    }

    /**
     * A-VIS-06 人工到馆登记
     * POST /api/v1/admin/visit-reservations/{id}/arrival-check (visit_reservation.arrival_check)
     */
    public function arrivalCheck(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'arrival_result' => ['required', 'string', 'in:attended,no_show'],
            'actual_attendee_count' => ['required', 'integer', 'min:0'],
            'checkin_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $arrivalResult = $validated['arrival_result'];
        $actualCount = (int) $validated['actual_attendee_count'];

        if ($arrivalResult === 'no_show' && $actualCount !== 0) {
            throw ApiException::fromCode(ErrorCode::INVALID_ARRIVAL_COUNT, '爽约时实际到馆人数必须为0');
        }
        if ($arrivalResult === 'attended' && $actualCount < 1) {
            throw ApiException::fromCode(ErrorCode::INVALID_ARRIVAL_COUNT, '实际到馆人数必须在1至预约人数之间');
        }

        $admin = $this->admin($request);

        return $this->ok(
            $request,
            $service->checkIn($admin, $id, $actualCount, $validated['checkin_note'] ?? null),
        );
    }

    /**
     * A-VIS-07 参观时间段列表
     * GET /api/v1/admin/visit-time-slots (visit_slot.view)
     */
    public function timeSlots(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'is_enabled' => ['nullable', 'in:0,1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
        ]);

        $filters = array_filter(
            $validated,
            static fn (mixed $value): bool => $value !== null && $value !== '',
        );

        return $this->ok($request, $service->listTimeSlots($filters));
    }

    /**
     * A-VIS-08 新增参观时间段
     * POST /api/v1/admin/visit-time-slots (visit_slot.create)
     */
    public function storeTimeSlot(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:50'],
            'start_time' => ['required', 'date_format:H:i:s'],
            'end_time' => ['required', 'date_format:H:i:s'],
            'capacity' => ['required', 'integer', 'min:1'],
            'description' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_enabled' => ['nullable', 'boolean'],
        ]);

        $admin = $this->admin($request);

        return $this->ok($request, $service->createTimeSlot($admin, $validated));
    }

    /**
     * A-VIS-09 修改参观时间段
     * PATCH /api/v1/admin/visit-time-slots/{id} (visit_slot.update)
     */
    public function updateTimeSlot(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:50'],
            'start_time' => ['sometimes', 'required', 'date_format:H:i:s'],
            'end_time' => ['sometimes', 'required', 'date_format:H:i:s'],
            'capacity' => ['sometimes', 'required', 'integer', 'min:1'],
            'description' => ['sometimes', 'nullable', 'string', 'max:255'],
            'sort_order' => ['sometimes', 'required', 'integer', 'min:0'],
            'is_enabled' => ['prohibited'],
        ]);

        $admin = $this->admin($request);

        return $this->ok($request, $service->updateTimeSlot($admin, $id, $validated));
    }

    /**
     * A-VIS-10 启用或停用参观时间段
     * PATCH /api/v1/admin/visit-time-slots/{id}/status (visit_slot.status)
     */
    public function updateTimeSlotStatus(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $validated = $request->validate([
            'is_enabled' => ['required', 'boolean'],
        ]);

        $admin = $this->admin($request);

        return $this->ok(
            $request,
            $service->updateTimeSlotStatus($admin, $id, (bool) $validated['is_enabled']),
        );
    }

    /**
     * A-VIS-11 特殊闭馆日期列表
     * GET /api/v1/admin/visit-closed-dates (visit_closed_date.view)
     */
    public function closedDates(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d'],
            'include_deleted' => ['nullable', 'in:0,1'],
            'page' => ['nullable', 'integer', 'min:1'],
            'page_size' => ['nullable', 'integer', 'min:1'],
        ]);

        $filters = array_filter(
            $validated,
            static fn (mixed $value): bool => $value !== null && $value !== '',
        );

        return $this->ok($request, $service->listClosedDates($filters));
    }

    /**
     * A-VIS-12 新增特殊闭馆日期
     * POST /api/v1/admin/visit-closed-dates (visit_closed_date.create)
     */
    public function storeClosedDate(Request $request, VisitReservationService $service): JsonResponse
    {
        $validated = $request->validate([
            'closed_date' => ['required', 'date_format:Y-m-d'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $admin = $this->admin($request);

        return $this->ok($request, $service->createClosedDate($admin, $validated));
    }

    /**
     * A-VIS-13 删除特殊闭馆日期
     * DELETE /api/v1/admin/visit-closed-dates/{id} (visit_closed_date.delete)
     */
    public function destroyClosedDate(Request $request, VisitReservationService $service, int $id): JsonResponse
    {
        $admin = $this->admin($request);

        return $this->ok($request, $service->deleteClosedDate($admin, $id));
    }

    private function admin(Request $request): AdminUser
    {
        /** @var AdminUser $admin */
        $admin = $request->user('admin') ?? $request->user();

        return $admin;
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
