<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    /**
     * A-STAT-01 管理后台仪表盘概览
     */
    public function overview(Request $request): JsonResponse
    {
        $specimenTotal = DB::table('specimens')->whereNull('deleted_at')->count();
        $specimenPublished = DB::table('specimens')
            ->whereNull('deleted_at')
            ->where('display_status', 'published')
            ->count();
        $categoryCount = DB::table('specimen_categories')->count();

        $inventorySummary = DB::table('specimens')
            ->whereNull('deleted_at')
            ->selectRaw('COALESCE(SUM(total_quantity), 0) AS total_quantity')
            ->selectRaw('COALESCE(SUM(available_quantity), 0) AS available_quantity')
            ->selectRaw('COALESCE(SUM(borrowed_quantity), 0) AS borrowed_quantity')
            ->selectRaw('COALESCE(SUM(abnormal_pending_quantity), 0) AS abnormal_pending_quantity')
            ->first();

        $pendingReservations = DB::table('visit_reservations')
            ->where('status', 'pending_review')
            ->count();
        $reservationPeopleTotal = (int) DB::table('visit_reservations')
            ->whereIn('status', ['pending_review', 'approved', 'visited'])
            ->sum('party_size');

        $borrowingApplicationCount = DB::table('specimen_borrowings')->count();
        $borrowingApplicationQuantity = (int) DB::table('specimen_borrowings')->sum('request_quantity');
        $actualLentQuantity = (int) DB::table('specimen_borrowing_lends')->sum('actual_quantity');
        $currentBorrowedQuantity = (int) ($inventorySummary->borrowed_quantity ?? 0);

        $pendingBorrowings = DB::table('specimen_borrowings')
            ->where('status', 'pending_review')
            ->count();
        $activeBorrowings = DB::table('specimen_borrowings')
            ->whereIn('status', ['lent', 'partially_returned', 'overdue'])
            ->count();
        $overdueBorrowings = DB::table('specimen_borrowings')
            ->where('status', 'overdue')
            ->count();

        $pendingInventoryAnomalies = DB::table('specimen_inventory_anomalies')
            ->where('status', 'pending_repair')
            ->count();

        $pendingActivityRegistrations = DB::table('activity_registrations')
            ->where('status', 'pending_review')
            ->count();

        $today = now()->toDateString();
        $todayVisits = (int) DB::table('visit_reservations')
            ->whereDate('visit_date', $today)
            ->whereIn('status', ['approved', 'visited'])
            ->sum('party_size');

        $articleCount = DB::table('science_articles')->whereNull('deleted_at')->count();
        $activityCount = DB::table('activities')->whereNull('deleted_at')->count();
        $registeredUserCount = DB::table('users')->count();

        $unreadNotifications = DB::table('notifications')->whereNull('read_at')->count();
        $recentNotifications = DB::table('notifications')
            ->where('created_at', '>=', now()->subDays(7))
            ->count();

        return ApiResponse::success([
            'specimen_total' => $specimenTotal,
            'specimen_published' => $specimenPublished,
            'category_count' => $categoryCount,
            'inventory' => [
                'total_quantity' => (int) ($inventorySummary->total_quantity ?? 0),
                'available_quantity' => (int) ($inventorySummary->available_quantity ?? 0),
                'borrowed_quantity' => $currentBorrowedQuantity,
                'abnormal_pending_quantity' => (int) ($inventorySummary->abnormal_pending_quantity ?? 0),
            ],
            'pending_reservations' => $pendingReservations,
            'reservation_people_total' => $reservationPeopleTotal,
            'borrowing_application_count' => $borrowingApplicationCount,
            'borrowing_application_quantity' => $borrowingApplicationQuantity,
            'actual_lent_quantity' => $actualLentQuantity,
            'borrow_quantity' => $actualLentQuantity,
            'current_borrowed_quantity' => $currentBorrowedQuantity,
            'pending_borrowings' => $pendingBorrowings,
            'active_borrowings' => $activeBorrowings,
            'overdue_borrowings' => $overdueBorrowings,
            'pending_inventory_anomalies' => $pendingInventoryAnomalies,
            'pending_activity_registrations' => $pendingActivityRegistrations,
            'today_visits' => $todayVisits,
            'article_count' => $articleCount,
            'activity_count' => $activityCount,
            'registered_user_count' => $registeredUserCount,
            'unread_notifications' => $unreadNotifications,
            'recent_notifications' => $recentNotifications,
        ]);
    }

    /**
     * A-STAT-02 管理后台分维度数据统计
     */
    public function statistics(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
        ]);

        $dateTo = isset($validated['date_to'])
            ? Carbon::createFromFormat('Y-m-d', $validated['date_to'])->endOfDay()
            : now()->endOfDay();

        $dateFrom = isset($validated['date_from'])
            ? Carbon::createFromFormat('Y-m-d', $validated['date_from'])->startOfDay()
            : $dateTo->copy()->subDays(29)->startOfDay();

        $reservations = DB::table('visit_reservations')
            ->whereBetween('created_at', [$dateFrom, $dateTo])
            ->selectRaw('COUNT(*) AS total_count')
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'approved') AS approved_count")
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'visited') AS visited_count")
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_count")
            ->selectRaw('COALESCE(SUM(party_size), 0) AS total_party_size')
            ->selectRaw('COALESCE(SUM(actual_attendee_count), 0) AS total_actual_visitors')
            ->first();

        $borrowings = DB::table('specimen_borrowings')
            ->whereBetween('created_at', [$dateFrom, $dateTo])
            ->selectRaw('COUNT(*) AS application_count')
            ->selectRaw('COALESCE(SUM(request_quantity), 0) AS application_quantity')
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'overdue') AS overdue_count")
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'returned') AS returned_count")
            ->first();

        $actualLentQuantity = (int) DB::table('specimen_borrowing_lends')
            ->whereBetween('lent_at', [$dateFrom, $dateTo])
            ->sum('actual_quantity');

        $activities = DB::table('activity_registrations')
            ->whereBetween('created_at', [$dateFrom, $dateTo])
            ->selectRaw('COUNT(*) AS registration_count')
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'approved') AS approved_count")
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'attended') AS attended_count")
            ->selectRaw("COUNT(*) FILTER (WHERE status = 'no_show') AS no_show_count")
            ->first();

        $specimenViews = (int) DB::table('specimens')->whereNull('deleted_at')->sum('view_count');
        $specimenFavorites = DB::table('specimen_favorites')
            ->whereBetween('created_at', [$dateFrom, $dateTo])
            ->count();

        $articleViews = (int) DB::table('science_articles')->whereNull('deleted_at')->sum('view_count');
        $articleFavorites = DB::table('science_article_favorites')
            ->whereBetween('created_at', [$dateFrom, $dateTo])
            ->count();

        return ApiResponse::success([
            'date_from' => $dateFrom->toDateString(),
            'date_to' => $dateTo->toDateString(),
            'reservations' => [
                'total_count' => (int) ($reservations->total_count ?? 0),
                'approved_count' => (int) ($reservations->approved_count ?? 0),
                'visited_count' => (int) ($reservations->visited_count ?? 0),
                'cancelled_count' => (int) ($reservations->cancelled_count ?? 0),
                'total_party_size' => (int) ($reservations->total_party_size ?? 0),
                'total_actual_visitors' => (int) ($reservations->total_actual_visitors ?? 0),
            ],
            'borrowings' => [
                'application_count' => (int) ($borrowings->application_count ?? 0),
                'application_quantity' => (int) ($borrowings->application_quantity ?? 0),
                'actual_lent_quantity' => $actualLentQuantity,
                'borrow_quantity' => $actualLentQuantity,
                'overdue_count' => (int) ($borrowings->overdue_count ?? 0),
                'returned_count' => (int) ($borrowings->returned_count ?? 0),
            ],
            'activities' => [
                'registration_count' => (int) ($activities->registration_count ?? 0),
                'approved_count' => (int) ($activities->approved_count ?? 0),
                'attended_count' => (int) ($activities->attended_count ?? 0),
                'no_show_count' => (int) ($activities->no_show_count ?? 0),
            ],
            'engagement' => [
                'specimen_view_count' => $specimenViews,
                'specimen_favorite_count' => $specimenFavorites,
                'article_view_count' => $articleViews,
                'article_favorite_count' => $articleFavorites,
            ],
        ]);
    }
}
