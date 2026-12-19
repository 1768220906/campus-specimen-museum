<?php

namespace App\Enums;

enum PermissionCode: string
{
    // 仪表盘/统计
    case DASHBOARD_VIEW = 'dashboard.view';
    case STATISTICS_VIEW = 'statistics.view';

    // 管理员与角色（普通管理权限）
    case ADMIN_USER_VIEW = 'admin_user.view';
    case ADMIN_USER_UPDATE = 'admin_user.update';
    case ADMIN_USER_STATUS = 'admin_user.status';
    case ADMIN_USER_RESET_PASSWORD = 'admin_user.reset_password';
    case ADMIN_USER_ASSIGN_ROLE = 'admin_user.assign_role';
    case ROLE_VIEW = 'role.view';
    case PERMISSION_VIEW = 'permission.view';

    // 超级管理员专属
    case ADMIN_USER_CREATE = 'admin_user.create';
    case ROLE_UPDATE_PERMISSION = 'role.update_permission';

    // 用户
    case USER_VIEW = 'user.view';
    case USER_STATUS = 'user.status';

    // 标本分类
    case SPECIMEN_CATEGORY_VIEW = 'specimen_category.view';
    case SPECIMEN_CATEGORY_CREATE = 'specimen_category.create';
    case SPECIMEN_CATEGORY_UPDATE = 'specimen_category.update';
    case SPECIMEN_CATEGORY_DELETE = 'specimen_category.delete';

    // 标本
    case SPECIMEN_VIEW = 'specimen.view';
    case SPECIMEN_CREATE = 'specimen.create';
    case SPECIMEN_UPDATE = 'specimen.update';
    case SPECIMEN_STATUS = 'specimen.status';
    case SPECIMEN_DELETE = 'specimen.delete';
    case SPECIMEN_IMAGE_MANAGE = 'specimen.image_manage';

    // 库存
    case INVENTORY_VIEW = 'inventory.view';
    case INVENTORY_INBOUND = 'inventory.inbound';
    case INVENTORY_ADJUST = 'inventory.adjust';
    case INVENTORY_ANOMALY_PROCESS = 'inventory.anomaly_process';

    // 参观预约
    case VISIT_RESERVATION_VIEW = 'visit_reservation.view';
    case VISIT_RESERVATION_REVIEW = 'visit_reservation.review';
    case VISIT_RESERVATION_CANCEL = 'visit_reservation.cancel';
    case VISIT_RESERVATION_ARRIVAL_CHECK = 'visit_reservation.arrival_check';
    case VISIT_SLOT_VIEW = 'visit_slot.view';
    case VISIT_SLOT_CREATE = 'visit_slot.create';
    case VISIT_SLOT_UPDATE = 'visit_slot.update';
    case VISIT_SLOT_STATUS = 'visit_slot.status';
    case VISIT_CLOSED_DATE_VIEW = 'visit_closed_date.view';
    case VISIT_CLOSED_DATE_CREATE = 'visit_closed_date.create';
    case VISIT_CLOSED_DATE_DELETE = 'visit_closed_date.delete';

    // 标本借用
    case BORROWING_VIEW = 'borrowing.view';
    case BORROWING_REVIEW = 'borrowing.review';
    case BORROWING_CANCEL = 'borrowing.cancel';
    case BORROWING_LEND = 'borrowing.lend';
    case BORROWING_RETURN = 'borrowing.return';

    // 科普文章
    case ARTICLE_CATEGORY_VIEW = 'article_category.view';
    case ARTICLE_CATEGORY_CREATE = 'article_category.create';
    case ARTICLE_CATEGORY_UPDATE = 'article_category.update';
    case ARTICLE_CATEGORY_DELETE = 'article_category.delete';
    case ARTICLE_VIEW = 'article.view';
    case ARTICLE_CREATE = 'article.create';
    case ARTICLE_UPDATE = 'article.update';
    case ARTICLE_STATUS = 'article.status';
    case ARTICLE_DELETE = 'article.delete';
    case ARTICLE_ENGAGEMENT = 'article.engagement';

    // 科普活动
    case ACTIVITY_VIEW = 'activity.view';
    case ACTIVITY_CREATE = 'activity.create';
    case ACTIVITY_UPDATE = 'activity.update';
    case ACTIVITY_STATUS = 'activity.status';
    case ACTIVITY_DELETE = 'activity.delete';
    case ACTIVITY_REGISTRATION_VIEW = 'activity.registration_view';
    case ACTIVITY_REVIEW = 'activity.review';
    case ACTIVITY_CANCEL = 'activity.cancel';
    case ACTIVITY_ATTENDANCE = 'activity.attendance';

    // 公告与轮播
    case ANNOUNCEMENT_VIEW = 'announcement.view';
    case ANNOUNCEMENT_CREATE = 'announcement.create';
    case ANNOUNCEMENT_UPDATE = 'announcement.update';
    case ANNOUNCEMENT_STATUS = 'announcement.status';
    case ANNOUNCEMENT_DELETE = 'announcement.delete';
    case BANNER_VIEW = 'banner.view';
    case BANNER_CREATE = 'banner.create';
    case BANNER_UPDATE = 'banner.update';
    case BANNER_STATUS = 'banner.status';
    case BANNER_SORT = 'banner.sort';
    case BANNER_DELETE = 'banner.delete';

    // 系统配置
    case SYSTEM_SETTING_VIEW = 'system_setting.view';
    case SYSTEM_SETTING_UPDATE = 'system_setting.update';

    // 通知查询
    case NOTIFICATION_VIEW = 'notification.view';
    case NOTIFICATION_STATS = 'notification.stats';

    // 操作日志
    case OPERATION_LOG_VIEW = 'operation_log.view';

    // 公共媒体
    case MEDIA_UPLOAD = 'media.upload';

    public function isSuperAdminOnly(): bool
    {
        return match ($this) {
            self::ADMIN_USER_CREATE,
            self::ROLE_UPDATE_PERMISSION => true,
            default => false,
        };
    }

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
