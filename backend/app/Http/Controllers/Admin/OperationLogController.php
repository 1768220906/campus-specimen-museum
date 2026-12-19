<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Throwable;

class OperationLogController extends Controller
{
    /**
     * A-LOG-01 操作日志列表
     */
    public function index(Request $request): JsonResponse
    {
        $query = DB::table('operation_logs');

        if ($request->filled('admin_user_id')) {
            $query->where('admin_user_id', (int) $request->query('admin_user_id'));
        }

        if ($request->filled('event_type')) {
            $query->where('event_type', (string) $request->query('event_type'));
        }

        if ($request->filled('module')) {
            $query->where('module', (string) $request->query('module'));
        }

        if ($request->filled('action')) {
            $query->where('action', (string) $request->query('action'));
        }

        if ($request->filled('actor_account')) {
            $actorAccount = (string) $request->query('actor_account');
            $query->where(function ($sub) use ($actorAccount) {
                $sub->where('actor_account', $actorAccount)
                    ->orWhere('actor_account', 'like', '%' . $actorAccount . '%');
            });
        }

        if ($request->filled('keyword')) {
            $keyword = '%' . (string) $request->query('keyword') . '%';
            $query->where(function ($sub) use ($keyword) {
                $sub->where('actor_account', 'like', $keyword)
                    ->orWhere('actor_name', 'like', $keyword)
                    ->orWhere('summary', 'like', $keyword);
            });
        }

        $dateFrom = $this->parseDate($request->query('date_from'));
        if ($dateFrom !== null) {
            $query->where('created_at', '>=', $dateFrom->copy()->startOfDay());
        }

        $dateTo = $this->parseDate($request->query('date_to'));
        if ($dateTo !== null) {
            $query->where('created_at', '<=', $dateTo->copy()->endOfDay());
        }

        $page = max(1, (int) $request->query('page', 1));
        $pageSize = (int) $request->query('page_size', 20);
        if ($pageSize < 1) {
            $pageSize = 20;
        }
        $pageSize = min($pageSize, 100);

        $total = (int) (clone $query)->count();
        $totalPages = $total > 0 ? (int) ceil($total / $pageSize) : 0;

        $rows = $query
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->offset(($page - 1) * $pageSize)
            ->limit($pageSize)
            ->get([
                'id',
                'event_type',
                'actor_account',
                'actor_name',
                'actor_roles',
                'module',
                'action',
                'target_type',
                'target_id',
                'summary',
                'ip_address',
                'created_at',
            ]);

        $items = [];
        foreach ($rows as $row) {
            $items[] = [
                'id' => (int) $row->id,
                'event_type' => $row->event_type,
                'actor_account' => $row->actor_account,
                'actor_name' => $row->actor_name,
                'actor_roles' => $row->actor_roles,
                'module' => $row->module,
                'action' => $row->action,
                'target_type' => $row->target_type ?? null,
                'target_id' => isset($row->target_id) ? (int) $row->target_id : null,
                'summary' => $row->summary,
                'ip_address' => $row->ip_address ?? null,
                'created_at' => $this->formatDateTime($row->created_at),
            ];
        }

        return $this->respond($request, [
            'items' => $items,
            'pagination' => [
                'page' => $page,
                'page_size' => $pageSize,
                'total' => $total,
                'total_pages' => $totalPages,
                'has_more' => $page < $totalPages,
            ],
        ]);
    }

    /**
     * A-LOG-02 操作日志详情
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $row = DB::table('operation_logs')->where('id', $id)->first();

        if ($row === null) {
            return $this->respond(
                $request,
                null,
                404,
                '操作日志不存在',
                40401
            );
        }

        $detail = $row->detail ?? null;
        if (is_string($detail) && $detail !== '') {
            $decoded = json_decode($detail, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                $detail = $decoded;
            }
        }

        $data = [
            'id' => (int) $row->id,
            'event_type' => $row->event_type ?? null,
            'actor_account' => $row->actor_account ?? null,
            'actor_name' => $row->actor_name ?? null,
            'actor_roles' => $row->actor_roles ?? null,
            'module' => $row->module ?? null,
            'action' => $row->action ?? null,
            'target_type' => $row->target_type ?? null,
            'target_id' => isset($row->target_id) ? (int) $row->target_id : null,
            'summary' => $row->summary ?? null,
            'detail' => $detail,
            'ip_address' => $row->ip_address ?? null,
            'user_agent' => $row->user_agent ?? null,
            'created_at' => $this->formatDateTime($row->created_at ?? null),
        ];

        return $this->respond($request, $data);
    }

    private function parseDate(mixed $value): ?Carbon
    {
        if (!is_string($value) || trim($value) === '') {
            return null;
        }

        try {
            return Carbon::parse(trim($value));
        } catch (Throwable) {
            return null;
        }
    }

    private function formatDateTime(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        try {
            return Carbon::parse((string) $value)->toIso8601String();
        } catch (Throwable) {
            return (string) $value;
        }
    }

    private function respond(
        Request $request,
        mixed $data,
        int $httpStatus = 200,
        string $message = '获取成功',
        int $code = 200
    ): JsonResponse {
        return response()->json([
            'code' => $code,
            'message' => $message,
            'data' => $data,
            'request_id' => $this->requestId($request),
        ], $httpStatus);
    }

    private function requestId(Request $request): string
    {
        $requestId = $request->attributes->get('request_id');
        if (is_string($requestId) && $requestId !== '') {
            return $requestId;
        }

        $header = $request->header('X-Request-ID');
        if (is_string($header) && $header !== '') {
            return $header;
        }

        return 'req_' . substr(bin2hex(random_bytes(8)), 0, 12);
    }
}
