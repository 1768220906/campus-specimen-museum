<?php

namespace App\Services;

use App\Models\ScienceArticle;
use App\Models\Specimen;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * 30-minute deduplicated view counter for public content (specimens, science articles).
 *
 * Visitor identity:
 * - Authenticated mini-program user: user:{id}
 * - Guest: visitor:{X-Visitor-Id} (a UUID v4 is generated when absent/invalid)
 */
class ViewCountService
{
    private const DEDUP_TTL_SECONDS = 1800;

    /**
     * @return array{counted: bool, visitor_id: ?string}
     */
    public function record(string $type, int $targetId, Request $request): array
    {
        $modelClass = $this->modelClass($type);
        if ($modelClass === null || $targetId <= 0) {
            return ['counted' => false, 'visitor_id' => null];
        }

        $user = $request->user('mini_user');
        $visitorId = null;

        if ($user instanceof User) {
            $actorKey = 'user:'.$user->id;
        } else {
            $visitorId = $this->resolveVisitorId($request);
            $actorKey = 'visitor:'.$visitorId;
        }

        $cacheKey = "view_dedup:{$type}:{$targetId}:{$actorKey}";

        try {
            $counted = (bool) Cache::add($cacheKey, 1, self::DEDUP_TTL_SECONDS);
        } catch (Throwable) {
            // Cache failures must never block public content reading.
            $counted = false;
        }

        if ($counted) {
            try {
                $modelClass::query()->whereKey($targetId)->increment('view_count');
            } catch (Throwable $e) {
                // Keep the read path resilient; do not fail content display on counter errors.
                report($e);
                $counted = false;
            }
        }

        return [
            'counted' => $counted,
            'visitor_id' => $visitorId,
        ];
    }

    private function resolveVisitorId(Request $request): string
    {
        $raw = trim((string) $request->header('X-Visitor-Id', ''));

        if ($raw !== '' && strlen($raw) <= 64 && preg_match('/^[A-Za-z0-9._:-]+$/', $raw) === 1) {
            return $raw;
        }

        return Str::uuid()->toString();
    }

    /**
     * @return class-string<Specimen|ScienceArticle>|null
     */
    private function modelClass(string $type): ?string
    {
        return match (strtolower($type)) {
            'specimen', 'specimens' => Specimen::class,
            'article', 'articles', 'science_article', 'science_articles' => ScienceArticle::class,
            default => null,
        };
    }
}
