<?php

namespace App\Services;

use App\Enums\ErrorCode;
use App\Exceptions\ApiException;
use Closure;
use Illuminate\Contracts\Cache\Repository as CacheRepository;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Isolated Idempotency Service (Fail-Closed).
 *
 * Uses dedicated cache store `idempotency` (separate table `idempotency_cache`),
 * isolated from normal display cache flushes.
 */
class IdempotencyService
{
    /**
     * Execute a write callback under idempotency protection if X-Idempotency-Key is supplied.
     *
     * @param  Closure(): JsonResponse  $callback
     */
    public function execute(
        Request $request,
        string $actorType,
        int|string $actorId,
        Closure $callback,
        bool $required = false,
    ): JsonResponse {
        $key = trim((string) $request->header('X-Idempotency-Key', ''));

        if ($key === '') {
            if ($required) {
                throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, '缺少幂等键 X-Idempotency-Key', [
                    'errors' => ['X-Idempotency-Key' => ['请求头 X-Idempotency-Key 不能为空']],
                ]);
            }

            return $callback();
        }

        if (mb_strlen($key) > 128) {
            throw ApiException::fromCode(ErrorCode::VALIDATION_FAILED, '幂等键长度不能超过 128 个字符');
        }

        $store = $this->resolveStore();
        $generation = (string) config('museum.idempotency.generation', 'v1');
        $ttlSeconds = (int) config('museum.idempotency.ttl_seconds', 86400);
        $fingerprint = $this->fingerprint($request);
        $cacheKey = $this->buildKey($generation, $actorType, (string) $actorId, $request->method(), $request->path(), $key);

        try {
            $existing = $store->get($cacheKey);
        } catch (Throwable $e) {
            Log::error('Idempotency store read failure (fail-closed)', ['error' => $e->getMessage()]);
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR);
        }

        if (is_array($existing)) {
            return $this->handleExistingRecord($existing, $fingerprint);
        }

        // Atomic placeholder reservation
        $placeholder = [
            'status' => 'processing',
            'fingerprint' => $fingerprint,
            'created_at' => now()->toIso8601String(),
        ];

        try {
            $reserved = $store->add($cacheKey, $placeholder, $ttlSeconds);
        } catch (Throwable $e) {
            Log::error('Idempotency store reserve failure (fail-closed)', ['error' => $e->getMessage()]);
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR);
        }

        if (! $reserved) {
            // Concurrent request reserved it first
            try {
                $existing = $store->get($cacheKey);
            } catch (Throwable $e) {
                Log::error('Idempotency store re-read failure (fail-closed)', ['error' => $e->getMessage()]);
                throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR);
            }

            if (is_array($existing)) {
                return $this->handleExistingRecord($existing, $fingerprint);
            }

            throw ApiException::fromCode(ErrorCode::IDEMPOTENCY_CONFLICT);
        }

        try {
            $response = $callback();
        } catch (ApiException $e) {
            // Business validation/domain rejection before commit: safe to release placeholder
            $this->safeForget($store, $cacheKey);
            throw $e;
        } catch (Throwable $e) {
            // Uncertain commit outcome: DO NOT release placeholder (Fail-Closed)
            Log::error('Idempotency execution uncertain failure; keeping placeholder', [
                'cache_key' => $cacheKey,
                'exception' => $e::class,
                'message' => $e->getMessage(),
            ]);
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR);
        }

        $snapshot = [
            'status' => 'completed',
            'fingerprint' => $fingerprint,
            'http_status' => $response->getStatusCode(),
            'body' => $response->getData(true),
            'completed_at' => now()->toIso8601String(),
        ];

        try {
            $store->put($cacheKey, $snapshot, $ttlSeconds);
        } catch (Throwable $e) {
            // Business committed but snapshot failed to persist: keep placeholder / fail-closed
            Log::error('Idempotency snapshot persist failure after commit', [
                'cache_key' => $cacheKey,
                'error' => $e->getMessage(),
            ]);
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR);
        }

        return $response;
    }

    private function handleExistingRecord(array $record, string $fingerprint): JsonResponse
    {
        if (($record['fingerprint'] ?? null) !== $fingerprint) {
            throw ApiException::fromCode(ErrorCode::IDEMPOTENCY_CONFLICT, '幂等键已被用于不同的请求内容');
        }

        if (($record['status'] ?? null) === 'completed' && isset($record['body']) && is_array($record['body'])) {
            return response()->json($record['body'], (int) ($record['http_status'] ?? 200));
        }

        throw ApiException::fromCode(ErrorCode::IDEMPOTENCY_CONFLICT, '请求正在处理中，请勿重复提交');
    }

    private function resolveStore(): CacheRepository
    {
        try {
            return Cache::store((string) config('museum.idempotency.store', 'idempotency'));
        } catch (Throwable $e) {
            Log::error('Idempotency store unavailable (fail-closed)', ['error' => $e->getMessage()]);
            throw ApiException::fromCode(ErrorCode::INTERNAL_ERROR);
        }
    }

    private function safeForget(CacheRepository $store, string $cacheKey): void
    {
        try {
            $store->forget($cacheKey);
        } catch (Throwable $e) {
            Log::warning('Failed to release idempotency placeholder after domain error', [
                'cache_key' => $cacheKey,
                'error' => $e->getMessage(),
            ]);
        }
    }

    private function buildKey(
        string $generation,
        string $actorType,
        string $actorId,
        string $method,
        string $path,
        string $idempotencyKey,
    ): string {
        return sprintf(
            'idem:%s:%s:%s:%s:%s:%s',
            $generation,
            $actorType,
            $actorId,
            strtoupper($method),
            trim($path, '/'),
            hash('sha256', $idempotencyKey),
        );
    }

    private function fingerprint(Request $request): string
    {
        $payload = $this->canonicalize($request->all());

        return hash('sha256', json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '');
    }

    private function canonicalize(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }

        if (! array_is_list($value)) {
            ksort($value);
        }

        foreach ($value as $k => $v) {
            $value[$k] = $this->canonicalize($v);
        }

        return $value;
    }
}
