import {
  BookOpen,
  Boxes,
  CalendarCheck,
  ClipboardList,
  FolderTree,
  LayoutDashboard,
  Leaf,
  Megaphone,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Any one of these view permissions grants access (OR). */
  permissions: string[];
  end?: boolean;
  description: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: '运营概览',
    items: [
      {
        to: '/dashboard',
        label: '数据仪表盘',
        icon: LayoutDashboard,
        permissions: ['dashboard.view'],
        end: true,
        description: '馆藏运营指标、待办审核与近期统计',
      },
    ],
  },
  {
    label: '藏品与库存',
    items: [
      {
        to: '/specimens',
        label: '标本信息管理',
        icon: Leaf,
        permissions: ['specimen.view'],
        description: '标本档案、高清图集与展示状态',
      },
      {
        to: '/specimen-categories',
        label: '标本分类管理',
        icon: FolderTree,
        permissions: ['specimen_category.view'],
        description: '馆藏分类编码、封面与启停',
      },
      {
        to: '/inventory',
        label: '标本库存管理',
        icon: Boxes,
        permissions: ['inventory.view'],
        description: '库存四计数、变动流水与异常处理',
      },
    ],
  },
  {
    label: '预约与借用',
    items: [
      {
        to: '/reservations',
        label: '参观预约管理',
        icon: CalendarCheck,
        permissions: ['visit_reservation.view'],
        description: '预约审核、到馆核验、时段与闭馆日期',
      },
      {
        to: '/borrowings',
        label: '标本借用管理',
        icon: ClipboardList,
        permissions: ['borrowing.view'],
        description: '借用审核、实际借出与归还验收',
      },
    ],
  },
  {
    label: '科普与内容',
    items: [
      {
        to: '/content',
        label: '科普文章与活动',
        icon: BookOpen,
        permissions: ['activity.view', 'article.view', 'article_category.view'],
        description: '科普文章、文章分类与科普活动报名',
      },
      {
        to: '/announcements',
        label: '公告与轮播管理',
        icon: Megaphone,
        permissions: ['announcement.view', 'banner.view'],
        description: '公告通知与首页轮播图',
      },
    ],
  },
  {
    label: '系统与权限',
    items: [
      {
        to: '/users',
        label: '用户与权限日志',
        icon: Users,
        permissions: ['user.view', 'admin_user.view', 'role.view', 'operation_log.view'],
        description: '小程序用户、管理员与系统操作日志',
      },
      {
        to: '/rbac/roles',
        label: '角色与权限矩阵',
        icon: ShieldCheck,
        permissions: ['role.view'],
        description: '五类固定角色与权限矩阵配置',
      },
      {
        to: '/settings',
        label: '系统设置',
        icon: Settings,
        permissions: ['system_setting.view', 'visit_slot.view', 'visit_closed_date.view'],
        description: '场馆资料、参观时段与特殊闭馆日期',
      },
    ],
  },
];

export const ALL_NAV_ITEMS: Array<NavItem & { groupLabel: string }> = NAV_GROUPS.flatMap(
  (group) => group.items.map((item) => ({ ...item, groupLabel: group.label })),
);

export function getDefaultRoute(hasPermission: (code: string) => boolean): string {
  const firstAccessible = ALL_NAV_ITEMS.find((item) =>
    item.permissions.some((code) => hasPermission(code)),
  );
  return firstAccessible?.to ?? '/dashboard';
}

function matchDynamicHeader(pathname: string): { title: string; groupLabel: string } | null {
  const rules: Array<{ pattern: RegExp; title: string; groupLabel: string }> = [
    { pattern: /^\/specimens\/new\/?$/, title: '录入新标本档案', groupLabel: '藏品与库存' },
    { pattern: /^\/specimens\/[^/]+\/edit\/?$/, title: '编辑标本档案', groupLabel: '藏品与库存' },
    { pattern: /^\/reservations\/[^/]+\/?$/, title: '参观预约详情', groupLabel: '预约与借用' },
    { pattern: /^\/borrowings\/[^/]+\/?$/, title: '标本借用详情', groupLabel: '预约与借用' },
    {
      pattern: /^\/content\/activities\/new\/?$/,
      title: '发布科普活动',
      groupLabel: '科普与内容',
    },
    {
      pattern: /^\/content\/activities\/[^/]+\/edit\/?$/,
      title: '编辑科普活动',
      groupLabel: '科普与内容',
    },
    {
      pattern: /^\/content\/activities\/[^/]+\/registrations\/?$/,
      title: '活动报名名单',
      groupLabel: '科普与内容',
    },
    {
      pattern: /^\/content\/articles\/new\/?$/,
      title: '发布科普文章',
      groupLabel: '科普与内容',
    },
    {
      pattern: /^\/content\/articles\/[^/]+\/edit\/?$/,
      title: '编辑科普文章',
      groupLabel: '科普与内容',
    },
    { pattern: /^\/users\/[^/]+\/?$/, title: '校园用户详情档案', groupLabel: '系统与权限' },
  ];

  for (const rule of rules) {
    if (rule.pattern.test(pathname)) {
      return { title: rule.title, groupLabel: rule.groupLabel };
    }
  }
  return null;
}

export interface PageHeaderMeta {
  title: string;
  groupLabel: string;
  description: string;
}

export function getPageHeaderMeta(pathname: string): PageHeaderMeta {
  const dynamic = matchDynamicHeader(pathname);
  if (dynamic) {
    return {
      title: dynamic.title,
      groupLabel: dynamic.groupLabel,
      description: '校园标本馆数字管理平台 · Web 管理后台',
    };
  }

  // Longest matching nav path wins.
  const matched = [...ALL_NAV_ITEMS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));

  if (matched) {
    return {
      title: matched.label,
      groupLabel: matched.groupLabel,
      description: matched.description,
    };
  }

  return {
    title: '校园标本馆数字管理平台',
    groupLabel: 'Web 管理后台',
    description: 'Botanical Herbarium 馆藏数字管理',
  };
}
