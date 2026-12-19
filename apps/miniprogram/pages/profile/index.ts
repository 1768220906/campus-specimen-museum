import { authApi, notificationApi, userApi } from '../../services/api';
import { authStore, IDENTITY_LABELS, UserProfile } from '../../store/auth';
import { resolveMediaUrl } from '../../utils/format';

interface OverviewCounts {
  reservation: number;
  borrowing: number;
  activity: number;
  favorite: number;
}

interface StatItem {
  key: string;
  label: string;
  value: number;
  url: string;
}

interface MenuItem {
  key: string;
  label: string;
  desc: string;
  icon: string;
  url: string;
}

interface TapDatasetEvent {
  currentTarget: {
    dataset: Record<string, any>;
  };
}

const MENUS: MenuItem[] = [
  {
    key: 'edit',
    label: '个人资料与手机绑定',
    desc: '完善身份信息与联系方式',
    icon: '档',
    url: '/pages/profile/edit/index',
  },
  {
    key: 'reservations',
    label: '我的预约',
    desc: '查看参观预约记录',
    icon: '约',
    url: '/pages/visit/my-reservations/index',
  },
  {
    key: 'borrowings',
    label: '我的借用',
    desc: '查看标本借用申请',
    icon: '借',
    url: '/pages/borrowing/list/index',
  },
  {
    key: 'activities',
    label: '我的活动报名',
    desc: '查看科普活动报名记录',
    icon: '活',
    url: '/pages/activity/my-registrations/index',
  },
  {
    key: 'collection',
    label: '我的收藏与足迹',
    desc: '收藏的标本、文章与浏览记录',
    icon: '藏',
    url: '/pages/collection/index',
  },
  {
    key: 'notification',
    label: '消息通知',
    desc: '审核结果与系统提醒',
    icon: '信',
    url: '/pages/notification/list/index',
  },
  {
    key: 'legal',
    label: '服务协议与隐私政策',
    desc: '了解平台服务规则与信息保护',
    icon: '协',
    url: '/pages/legal/index?tab=tos',
  },
];

const EMPTY_OVERVIEW: OverviewCounts = {
  reservation: 0,
  borrowing: 0,
  activity: 0,
  favorite: 0,
};

function toCount(value: any): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (value && typeof value === 'object') {
    return toCount(value.count !== undefined ? value.count : (value.total !== undefined ? value.total : value.value));
  }
  return 0;
}

function extractCount(source: any, keys: string[]): number {
  if (!source || typeof source !== 'object') return 0;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (source[key] !== undefined && source[key] !== null) {
      return toCount(source[key]);
    }
  }
  return 0;
}

function buildInitials(name: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '访';
  if (/^[a-zA-Z]/.test(trimmed)) return trimmed.slice(0, 2).toUpperCase();
  return trimmed.slice(0, 1);
}

function maskPhone(phone?: string | null): string {
  if (!phone) return '';
  if (phone.length < 7) return phone;
  return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
}

function buildStats(overview: OverviewCounts): StatItem[] {
  return [
    {
      key: 'reservation',
      label: '预约',
      value: overview.reservation,
      url: '/pages/visit/my-reservations/index',
    },
    {
      key: 'borrowing',
      label: '借用',
      value: overview.borrowing,
      url: '/pages/borrowing/list/index',
    },
    {
      key: 'activity',
      label: '活动',
      value: overview.activity,
      url: '/pages/activity/my-registrations/index',
    },
    {
      key: 'favorite',
      label: '收藏',
      value: overview.favorite,
      url: '/pages/collection/index',
    },
  ];
}

Page({
  data: {
    isLoggedIn: false,
    loading: false,
    loggingOut: false,
    user: null as UserProfile | null,
    displayName: '微信用户',
    realName: '未填写真实姓名',
    initials: '访',
    avatarUrl: '',
    identityLabel: '',
    phoneDisplay: '',
    overview: { ...EMPTY_OVERVIEW },
    stats: buildStats(EMPTY_OVERVIEW),
    unreadCount: 0,
    unreadText: '',
    menus: MENUS,
  },

  onShow() {
    if (!authStore.isLoggedIn()) {
      this.resetToGuest();
      return;
    }
    const cached = authStore.getUser();
    if (cached) {
      this.applyUser(cached);
    }
    this.setData({ isLoggedIn: true });
    this.loadDashboard();
  },

  applyUser(user: UserProfile) {
    const nickname = (user.nickname || '').trim();
    const realName = (user.real_name || '').trim();
    const displayName = nickname || realName || '微信用户';
    const identityLabel = user.identity_type
      ? IDENTITY_LABELS[user.identity_type] || user.identity_type_label || user.identity_type
      : user.identity_type_label || '未完善身份';
    const phoneDisplay = user.phone_mask || maskPhone(user.phone) || '未绑定手机号';
    this.setData({
      user,
      displayName,
      realName: realName || '未填写真实姓名',
      initials: buildInitials(realName || nickname || displayName),
      avatarUrl: resolveMediaUrl(user.avatar_url),
      identityLabel,
      phoneDisplay,
    });
  },

  async loadDashboard() {
    this.setData({ loading: true });
    const results = await Promise.all([
      userApi.getProfile().catch(() => null),
      userApi.getOverview().catch(() => null),
      notificationApi.getUnreadCount().catch(() => null),
    ]);

    if (!authStore.isLoggedIn()) {
      this.resetToGuest();
      return;
    }

    const profile = results[0] as UserProfile | null;
    if (profile) {
      authStore.setUser(profile);
      this.applyUser(profile);
    }

    const overviewSource = (results[1] || {}) as Record<string, any>;
    const overview: OverviewCounts = {
      reservation: extractCount(overviewSource, [
        'reservation_count',
        'reservations',
        'reservation_total',
        'reservations_count',
        'reservation',
        'visit_reservations',
      ]),
      borrowing: extractCount(overviewSource, [
        'borrowing_count',
        'borrowings',
        'borrowing_total',
        'borrowings_count',
        'borrowing',
      ]),
      activity: extractCount(overviewSource, [
        'activity_count',
        'activities',
        'activity_total',
        'activity_registration_count',
        'activity_registrations',
        'registrations',
        'registration_count',
      ]),
      favorite: extractCount(overviewSource, [
        'favorite_count',
        'favorites',
        'favorite_total',
        'favorites_count',
        'collection_count',
        'collections',
      ]),
    };

    const unreadSource = (results[2] || {}) as Record<string, any>;
    const unreadCount = Math.max(
      0,
      toCount(unreadSource.unread_count !== undefined ? unreadSource.unread_count : unreadSource.count),
    );

    this.setData({
      overview,
      stats: buildStats(overview),
      unreadCount,
      unreadText: unreadCount > 99 ? '99+' : String(unreadCount),
      loading: false,
    });
  },

  resetToGuest() {
    this.setData({
      isLoggedIn: false,
      loading: false,
      loggingOut: false,
      user: null,
      displayName: '微信用户',
      realName: '未填写真实姓名',
      initials: '访',
      avatarUrl: '',
      identityLabel: '',
      phoneDisplay: '',
      overview: { ...EMPTY_OVERVIEW },
      stats: buildStats(EMPTY_OVERVIEW),
      unreadCount: 0,
      unreadText: '',
    });
  },

  onLoginTap() {
    wx.navigateTo({ url: '/pages/auth/login/index' });
  },

  onMenuTap(e: TapDatasetEvent) {
    const url = e.currentTarget.dataset.url as string;
    if (!url) return;
    wx.navigateTo({ url });
  },

  onStatTap(e: TapDatasetEvent) {
    const url = e.currentTarget.dataset.url as string;
    if (!url) return;
    wx.navigateTo({ url });
  },

  onLogoutTap() {
    if (this.data.loggingOut) return;
    wx.showModal({
      title: '退出登录',
      content: '确认退出当前账号吗？退出后仍可浏览公开内容，办理业务需重新登录。',
      confirmText: '退出登录',
      confirmColor: '#BA1A1A',
      success: async (res) => {
        if (!res.confirm) return;
        this.setData({ loggingOut: true });
        try {
          await authApi.logout();
        } catch {
          // 即使网络请求失败也清理本地会话
        } finally {
          authStore.clearSession();
          this.resetToGuest();
          wx.showToast({ title: '已退出登录', icon: 'none' });
        }
      },
    });
  },
});
