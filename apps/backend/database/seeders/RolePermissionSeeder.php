<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RolePermissionSeeder extends Seeder
{
    /**
     * Super-admin-only permissions that must never be granted to other roles.
     *
     * @var array<int, string>
     */
    private const SUPER_ADMIN_ONLY_PERMISSIONS = [
        'admin_user.create',
        'role.update_permission',
    ];

    /**
     * Seed the fixed roles, official permissions, and the role-permission matrix.
     */
    public function run(): void
    {
        $now = now();

        $roles = [
            [
                'code' => 'super_admin',
                'name' => '超级管理员',
                'description' => '拥有系统全部权限，负责管理员账号与角色权限配置',
                'sort_order' => 1,
            ],
            [
                'code' => 'specimen_admin',
                'name' => '标本管理员',
                'description' => '负责标本分类、标本信息、馆藏库存及公共媒体管理',
                'sort_order' => 2,
            ],
            [
                'code' => 'reservation_admin',
                'name' => '预约管理员',
                'description' => '负责参观预约审核、参观时段与闭馆日期维护及通知查询',
                'sort_order' => 3,
            ],
            [
                'code' => 'borrowing_admin',
                'name' => '借用管理员',
                'description' => '负责标本借用审核、借出归还登记及通知查询',
                'sort_order' => 4,
            ],
            [
                'code' => 'content_admin',
                'name' => '内容管理员',
                'description' => '负责科普文章、科普活动、公告轮播及公共媒体管理',
                'sort_order' => 5,
            ],
        ];

        foreach ($roles as $role) {
            DB::table('roles')->updateOrInsert(
                ['code' => $role['code']],
                [
                    'name' => $role['name'],
                    'description' => $role['description'],
                    'sort_order' => $role['sort_order'],
                    'updated_at' => $now,
                ]
            );
        }

        $permissionGroups = [
            'dashboard' => [
                ['view', '查看仪表盘'],
            ],
            'statistics' => [
                ['view', '查看数据统计'],
            ],
            'admin_user' => [
                ['view', '查看管理员'],
                ['update', '修改管理员'],
                ['status', '启用停用管理员'],
                ['reset_password', '重置管理员密码'],
                ['assign_role', '分配管理员角色'],
                ['create', '创建管理员'],
            ],
            'role' => [
                ['view', '查看角色'],
                ['update_permission', '调整角色权限'],
            ],
            'permission' => [
                ['view', '查看权限'],
            ],
            'user' => [
                ['view', '查看用户'],
                ['status', '启用停用用户'],
            ],
            'specimen_category' => [
                ['view', '查看标本分类'],
                ['create', '新增标本分类'],
                ['update', '编辑标本分类'],
                ['delete', '删除标本分类'],
            ],
            'specimen' => [
                ['view', '查看标本'],
                ['create', '新增标本'],
                ['update', '编辑标本'],
                ['status', '管理标本状态'],
                ['delete', '删除标本'],
                ['image_manage', '管理标本图片'],
            ],
            'inventory' => [
                ['view', '查看库存'],
                ['inbound', '标本入库'],
                ['adjust', '库存盘点调整'],
                ['anomaly_process', '处理库存异常'],
            ],
            'visit_reservation' => [
                ['view', '查看参观预约'],
                ['review', '审核参观预约'],
                ['cancel', '取消参观预约'],
                ['arrival_check', '参观到馆核验'],
            ],
            'visit_slot' => [
                ['view', '查看参观时段'],
                ['create', '新增参观时段'],
                ['update', '编辑参观时段'],
                ['status', '启停参观时段'],
            ],
            'visit_closed_date' => [
                ['view', '查看闭馆日期'],
                ['create', '新增闭馆日期'],
                ['delete', '解除闭馆日期'],
            ],
            'borrowing' => [
                ['view', '查看标本借用'],
                ['review', '审核标本借用'],
                ['cancel', '取消标本借用'],
                ['lend', '办理标本借出'],
                ['return', '办理标本归还'],
            ],
            'article_category' => [
                ['view', '查看文章分类'],
                ['create', '新增文章分类'],
                ['update', '编辑文章分类'],
                ['delete', '删除文章分类'],
            ],
            'article' => [
                ['view', '查看科普文章'],
                ['create', '新增科普文章'],
                ['update', '编辑科普文章'],
                ['status', '管理科普文章状态'],
                ['delete', '删除科普文章'],
                ['engagement', '查看文章互动数据'],
            ],
            'activity' => [
                ['view', '查看科普活动'],
                ['create', '新增科普活动'],
                ['update', '编辑科普活动'],
                ['status', '管理科普活动状态'],
                ['delete', '删除科普活动'],
                ['registration_view', '查看活动报名'],
                ['review', '审核活动报名'],
                ['cancel', '取消活动报名'],
                ['attendance', '登记活动到场'],
            ],
            'announcement' => [
                ['view', '查看公告'],
                ['create', '新增公告'],
                ['update', '编辑公告'],
                ['status', '管理公告状态'],
                ['delete', '删除公告'],
            ],
            'banner' => [
                ['view', '查看轮播图'],
                ['create', '新增轮播图'],
                ['update', '编辑轮播图'],
                ['status', '管理轮播图状态'],
                ['sort', '调整轮播图排序'],
                ['delete', '删除轮播图'],
            ],
            'system_setting' => [
                ['view', '查看系统配置'],
                ['update', '修改系统配置'],
            ],
            'notification' => [
                ['view', '查看通知'],
                ['stats', '查看通知统计'],
            ],
            'operation_log' => [
                ['view', '查看操作日志'],
            ],
            'media' => [
                ['upload', '上传公共媒体'],
            ],
        ];

        foreach ($permissionGroups as $module => $definitions) {
            $sortOrder = 0;

            foreach ($definitions as [$action, $name]) {
                $sortOrder++;

                DB::table('permissions')->updateOrInsert(
                    ['code' => $module . '.' . $action],
                    [
                        'name' => $name,
                        'module' => $module,
                        'permission_type' => $action === 'view' ? 'menu' : 'action',
                        'description' => '允许' . $name,
                        'sort_order' => $sortOrder,
                        'updated_at' => $now,
                    ]
                );
            }
        }

        $roleIds = DB::table('roles')
            ->whereIn('code', array_column($roles, 'code'))
            ->pluck('id', 'code');

        $permissionIds = DB::table('permissions')
            ->pluck('id', 'code');

        $assignments = [
            'super_admin' => $permissionIds->keys()->all(),
            'specimen_admin' => [
                'dashboard.view',
                'statistics.view',
                'specimen_category.view',
                'specimen_category.create',
                'specimen_category.update',
                'specimen_category.delete',
                'specimen.view',
                'specimen.create',
                'specimen.update',
                'specimen.status',
                'specimen.delete',
                'specimen.image_manage',
                'inventory.view',
                'inventory.inbound',
                'inventory.adjust',
                'inventory.anomaly_process',
                'media.upload',
            ],
            'reservation_admin' => [
                'dashboard.view',
                'statistics.view',
                'visit_reservation.view',
                'visit_reservation.review',
                'visit_reservation.cancel',
                'visit_reservation.arrival_check',
                'visit_slot.view',
                'visit_slot.create',
                'visit_slot.update',
                'visit_slot.status',
                'visit_closed_date.view',
                'visit_closed_date.create',
                'visit_closed_date.delete',
                'notification.view',
                'notification.stats',
            ],
            'borrowing_admin' => [
                'dashboard.view',
                'statistics.view',
                'borrowing.view',
                'borrowing.review',
                'borrowing.cancel',
                'borrowing.lend',
                'borrowing.return',
                'specimen.view',
                'inventory.view',
                'notification.view',
                'notification.stats',
            ],
            'content_admin' => [
                'dashboard.view',
                'statistics.view',
                'article_category.view',
                'article_category.create',
                'article_category.update',
                'article_category.delete',
                'article.view',
                'article.create',
                'article.update',
                'article.status',
                'article.delete',
                'article.engagement',
                'activity.view',
                'activity.create',
                'activity.update',
                'activity.status',
                'activity.delete',
                'activity.registration_view',
                'activity.review',
                'activity.cancel',
                'activity.attendance',
                'announcement.view',
                'announcement.create',
                'announcement.update',
                'announcement.status',
                'announcement.delete',
                'banner.view',
                'banner.create',
                'banner.update',
                'banner.status',
                'banner.sort',
                'banner.delete',
                'media.upload',
            ],
        ];

        foreach ($assignments as $roleCode => $permissionCodes) {
            $roleId = $roleIds[$roleCode] ?? null;

            if ($roleId === null) {
                continue;
            }

            if ($roleCode !== 'super_admin') {
                $permissionCodes = array_values(array_diff($permissionCodes, self::SUPER_ADMIN_ONLY_PERMISSIONS));
            }

            $resolvedPermissionIds = [];

            foreach ($permissionCodes as $permissionCode) {
                if (isset($permissionIds[$permissionCode])) {
                    $resolvedPermissionIds[] = $permissionIds[$permissionCode];
                }
            }

            $resolvedPermissionIds = array_values(array_unique($resolvedPermissionIds));

            // Keep each fixed role's permission matrix aligned with the official baseline.
            DB::table('role_permission')
                ->where('role_id', $roleId)
                ->whereNotIn('permission_id', $resolvedPermissionIds)
                ->delete();

            $existingPermissionIds = DB::table('role_permission')
                ->where('role_id', $roleId)
                ->pluck('permission_id')
                ->all();

            $missingPermissionIds = array_values(array_diff($resolvedPermissionIds, $existingPermissionIds));

            if ($missingPermissionIds === []) {
                continue;
            }

            $rows = [];

            foreach ($missingPermissionIds as $permissionId) {
                $rows[] = [
                    'role_id' => $roleId,
                    'permission_id' => $permissionId,
                    'created_at' => $now,
                ];
            }

            DB::table('role_permission')->insertOrIgnore($rows);
        }
    }
}
