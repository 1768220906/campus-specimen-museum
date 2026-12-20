<?php

namespace App\Http\Controllers\User;

use App\Models\Activity;
use App\Models\Announcement;
use App\Models\Banner;
use App\Models\ScienceArticle;
use App\Models\Specimen;
use App\Services\SystemSettingService;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PublicController
{
    public function __construct(
        private readonly SystemSettingService $systemSettings,
    ) {}

    /**
     * U-PUB-01 首页聚合
     */
    public function home(Request $request): JsonResponse
    {
        $settings = $this->systemSettings->getRow();

        $museum = [
            'name' => $settings['museum_name'] ?? '',
            'opening_hours' => $settings['opening_hours'] ?? '',
            'address' => $settings['address'] ?? '',
        ];

        $banners = $this->enabledBanners();

        $announcements = Announcement::query()
            ->where('status', 'published')
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $specimenImageOrder = static function ($query): void {
            $query->orderByDesc('is_cover')
                ->orderBy('sort_order')
                ->orderBy('id');
        };

        $specimenRelations = [
            'category',
            'images' => $specimenImageOrder,
        ];

        $hotSpecimens = Specimen::query()
            ->with($specimenRelations)
            ->where('display_status', 'published')
            ->orderByDesc('view_count')
            ->orderByDesc('id')
            ->limit(6)
            ->get()
            ->map(function (Specimen $specimen): array {
                $cover = $specimen->images->first();
                $coverUrl = $this->fileUrl($cover?->image_path);
                $categoryName = $specimen->category?->name;

                return array_merge($specimen->toArray(), [
                    'category_name' => $categoryName,
                    'category' => [
                        'id' => (int) $specimen->category_id,
                        'name' => $categoryName,
                    ],
                    'cover_url' => $coverUrl,
                    'cover_image_url' => $coverUrl,
                ]);
            })
            ->values()
            ->all();

        $latestSpecimens = Specimen::query()
            ->with($specimenRelations)
            ->where('display_status', 'published')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(6)
            ->get()
            ->map(function (Specimen $specimen): array {
                $cover = $specimen->images->first();
                $coverUrl = $this->fileUrl($cover?->image_path);
                $categoryName = $specimen->category?->name;

                return array_merge($specimen->toArray(), [
                    'category_name' => $categoryName,
                    'category' => [
                        'id' => (int) $specimen->category_id,
                        'name' => $categoryName,
                    ],
                    'cover_url' => $coverUrl,
                    'cover_image_url' => $coverUrl,
                ]);
            })
            ->values()
            ->all();

        $upcomingActivities = Activity::query()
            ->where('publish_status', 'published')
            ->where('start_at', '>=', now())
            ->orderBy('start_at')
            ->orderBy('id')
            ->limit(5)
            ->get()
            ->map(function (Activity $activity): array {
                $coverUrl = $this->fileUrl($activity->cover_image_path);

                return array_merge($activity->toArray(), [
                    'cover_url' => $coverUrl,
                    'cover_image_url' => $coverUrl,
                ]);
            })
            ->values()
            ->all();

        return ApiResponse::success([
            'museum' => $museum,
            'banners' => $banners,
            'announcements' => $announcements,
            'hot_specimens' => $hotSpecimens,
            'latest_specimens' => $latestSpecimens,
            'upcoming_activities' => $upcomingActivities,
        ]);
    }

    /**
     * U-PUB-02 轮播图列表
     */
    public function banners(Request $request): JsonResponse
    {
        return ApiResponse::success([
            'items' => $this->enabledBanners(),
        ]);
    }

    /**
     * U-PUB-03 公开系统设置
     */
    public function settings(Request $request): JsonResponse
    {
        $settings = $this->systemSettings->getRow();

        return ApiResponse::success([
            'museum_name' => $settings['museum_name'] ?? '',
            'museum_intro' => $settings['museum_intro'] ?? '',
            'opening_hours' => $settings['opening_hours'] ?? '',
            'closed_day_note' => $settings['closed_day_note'] ?? '',
            'address' => $settings['address'] ?? '',
            'contact_phone' => $settings['contact_phone'] ?? '',
            'advance_booking_days' => $settings['advance_booking_days'] ?? 14,
            'max_reservation_people' => $settings['max_reservation_people'] ?? 15,
            'reminder_advance_hours' => $settings['reminder_advance_hours'] ?? (int) config('reminder.advance_hours'),
        ]);
    }

    /**
     * Enabled, non-deleted banners whose target exists and is published.
     *
     * @return array<int, array<string, mixed>>
     */
    private function enabledBanners(): array
    {
        return Banner::query()
            ->where('is_enabled', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(function (Banner $banner): ?array {
                $targetId = $this->resolveBannerTargetId($banner);
                if ($targetId === null) {
                    return null;
                }

                $target = $this->resolvePublishedTarget((string) $banner->target_type, $targetId);
                if ($target === null) {
                    return null;
                }

                $summary = $target->getAttribute('title')
                    ?? $target->getAttribute('name');

                return [
                    'id' => (int) $banner->id,
                    'title' => $banner->title,
                    'image_url' => $this->fileUrl($banner->image_path),
                    'target_type' => $banner->target_type,
                    'target_id' => $targetId,
                    'sort_order' => (int) $banner->sort_order,
                    'target_summary' => $summary,
                ];
            })
            ->filter()
            ->values()
            ->all();
    }

    private function resolveBannerTargetId(Banner $banner): ?int
    {
        $id = match ((string) $banner->target_type) {
            'announcement' => $banner->announcement_id,
            'activity' => $banner->activity_id,
            'science_article' => $banner->science_article_id,
            'specimen' => $banner->specimen_id,
            default => null,
        };

        return $id !== null ? (int) $id : null;
    }

    private function resolvePublishedTarget(string $type, int $id): ?Model
    {
        return match ($type) {
            'announcement' => Announcement::query()->where('status', 'published')->find($id),
            'activity' => Activity::query()->where('publish_status', 'published')->find($id),
            'science_article' => ScienceArticle::query()->where('status', 'published')->find($id),
            'specimen' => Specimen::query()->where('display_status', 'published')->find($id),
            default => null,
        };
    }

    private function fileUrl(?string $path): ?string
    {
        if ($path === null || trim($path) === '') {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return $path;
        }

        return Storage::disk((string) config('museum.public_disk', 'public'))->url($path);
    }
}
