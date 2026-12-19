<?php

namespace App\Support;

use App\Enums\ErrorCode;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;

class ApiResponse
{
    public static function requestId(): string
    {
        $request = request();

        $existing = $request?->attributes->get('request_id');
        if (is_string($existing) && $existing !== '') {
            return $existing;
        }

        $generated = self::generateRequestId();
        $request?->attributes->set('request_id', $generated);

        return $generated;
    }

    public static function generateRequestId(): string
    {
        return sprintf('req_%s_%s', now()->format('Ymd'), strtolower(Str::random(8)));
    }

    public static function success(mixed $data = null, string $message = '获取成功'): JsonResponse
    {
        if ($data instanceof JsonResource) {
            $data = $data->resolve(request());
        }

        return response()->json([
            'code' => ErrorCode::SUCCESS->value,
            'message' => $message,
            'data' => $data,
            'request_id' => self::requestId(),
        ], 200);
    }

    /**
     * @param  callable|class-string<JsonResource>|null  $transformer
     */
    public static function paginated(
        LengthAwarePaginator $paginator,
        callable|string|null $transformer = null,
        string $message = '获取成功',
        array $extra = [],
    ): JsonResponse {
        $rawItems = $paginator->items();

        if (is_string($transformer) && is_subclass_of($transformer, JsonResource::class)) {
            $items = array_map(
                static fn ($item) => (new $transformer($item))->resolve(request()),
                $rawItems,
            );
        } elseif (is_callable($transformer)) {
            $items = array_map($transformer, $rawItems);
        } else {
            $items = $rawItems;
        }

        $page = $paginator->currentPage();
        $pageSize = $paginator->perPage();
        $total = $paginator->total();
        $totalPages = $paginator->lastPage();

        $payload = array_merge([
            'items' => array_values($items),
            'pagination' => [
                'page' => $page,
                'page_size' => $pageSize,
                'total' => $total,
                'total_pages' => $totalPages,
                'has_more' => $page < $totalPages,
            ],
        ], $extra);

        return self::success($payload, $message);
    }

    public static function error(
        ErrorCode $errorCode,
        ?string $message = null,
        mixed $data = null,
        ?int $httpStatus = null,
    ): JsonResponse {
        return response()->json([
            'code' => $errorCode->value,
            'message' => $message ?? $errorCode->defaultMessage(),
            'data' => $data,
            'request_id' => self::requestId(),
        ], $httpStatus ?? $errorCode->httpStatus());
    }
}
