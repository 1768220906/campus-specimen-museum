import { activityApi, notificationApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import { formatDateTime } from '../../../utils/format';

const PAGE_SIZE = 10;
const CURRENT_PAGE_URL = '/pages/notification/list/index';

interface NotificationItem {
  id: number;
  title: string;
  content: string;
  typeLabel: string;
  typeTone: string;
  timeText: string;
  isRead: boolean;
  navigable: boolean;
  businessType: string;
  visitReservationId: number | null;
  specimenBorrowingId: number | null;
  activityRegistrationId: number | null;
}

interface TypeMeta {
  label: string;
  tone: string;
  navigable: boolean;
}

interface TapDatasetEvent {
  currentTarget: {
    dataset: Record<string, any>;
  };
}

const NOTIFICATION_TYPE_MAP: Record<string, TypeMeta> = {
  visit_reservation: { label: '参观预约', tone: 'tag-primary', navigable: true },
  specimen_borrowing: { label: '标本借用', tone: 'tag-warning', navigable: true },
  activity_registration: { label: '活动报名', tone: 'tag-success', navigable: true },
};

const DEFAULT_TYPE_META: TypeMeta = {
  label: '系统通知',
  tone: 'tag-muted',
  navigable: false,
};

function toId(value: any): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function resolveIsRead(raw: any): boolean {
  if (typeof raw.is_read === 'boolean') return raw.is_read;
  if (typeof raw.is_read === 'number') return raw.is_read !== 0;
  if (typeof raw.is_read === 'string') {
    return raw.is_read === '1' || raw.is_read === 'true';
  }
  return Boolean(raw.read_at);
}

function mapNotification(raw: any): NotificationItem {
  const businessType = String(raw.business_type || raw.businessType || '');
  const meta = NOTIFICATION_TYPE_MAP[businessType] || DEFAULT_TYPE_META;
  return {
    id: Number(raw.id) || 0,
    title: raw.title || '消息通知',
    content: raw.content || raw.summary || '',
    typeLabel: meta.label,
    typeTone: meta.tone,
    timeText: formatDateTime(raw.created_at),
    isRead: resolveIsRead(raw),
    navigable: meta.navigable,
    businessType,
    visitReservationId: toId(raw.visit_reservation_id),
    specimenBorrowingId: toId(raw.specimen_borrowing_id),
    activityRegistrationId: toId(raw.activity_registration_id),
  };
}

function formatUnreadText(count: number): string {
  return count > 0 ? `未读 ${count} 条` : '暂无未读消息';
}

function resolveHasMore(
  res: any,
  loadedCount: number,
  pageSize: number,
  receivedCount: number,
  currentPage: number
): boolean {
  if (res) {
    if (typeof res.has_more === 'boolean') return res.has_more;
    if (typeof res.hasMore === 'boolean') return res.hasMore;
    if (typeof res.total === 'number') return loadedCount < res.total;
    if (typeof res.total_pages === 'number') return currentPage < res.total_pages;
    if (typeof res.totalPages === 'number') return currentPage < res.totalPages;
  }
  return receivedCount >= pageSize;
}

function resolveActivityId(detail: any): number | null {
  if (!detail) return null;
  if (detail.activity_id !== undefined && detail.activity_id !== null) {
    return toId(detail.activity_id);
  }
  if (
    detail.registration &&
    detail.registration.activity_id !== undefined &&
    detail.registration.activity_id !== null
  ) {
    return toId(detail.registration.activity_id);
  }
  if (detail.activity && detail.activity.id !== undefined && detail.activity.id !== null) {
    return toId(detail.activity.id);
  }
  return null;
}

function showActionError(title: string): void {
  wx.showToast({ title, icon: 'none', duration: 2000 });
}

Page({
  data: {
    loggedIn: false,
    loginPrompted: false,
    loading: false,
    loaded: false,
    loadError: false,
    loadingMore: false,
    markingAll: false,
    handlingTap: false,
    list: [] as NotificationItem[],
    page: 1,
    hasMore: false,
    unreadCount: 0,
    unreadText: formatUnreadText(0),
  },

  onShow() {
    if (!authStore.isLoggedIn()) {
      const shouldPrompt = !this.data.loginPrompted;
      this.setData({
        loggedIn: false,
        loginPrompted: true,
        loading: false,
        loaded: false,
        loadError: false,
        loadingMore: false,
        markingAll: false,
        handlingTap: false,
        list: [],
        page: 1,
        hasMore: false,
        unreadCount: 0,
        unreadText: formatUnreadText(0),
      });
      if (shouldPrompt) {
        authStore.requireLogin(CURRENT_PAGE_URL);
      }
      return;
    }

    const wasLoggedIn = this.data.loggedIn;
    this.setData({ loggedIn: true, loginPrompted: false });
    if (!wasLoggedIn || !this.data.loaded) {
      this.reload();
    } else {
      this.refreshUnread();
    }
  },

  async onPullDownRefresh(): Promise<void> {
    try {
      if (authStore.isLoggedIn()) {
        await this.reload();
      }
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  onReachBottom() {
    this.loadMore();
  },

  onRetry() {
    this.reload();
  },

  onGoLogin() {
    this.setData({ loginPrompted: true });
    authStore.requireLogin(CURRENT_PAGE_URL);
  },

  async reload(): Promise<void> {
    if (this.data.loading) return;
    const hadItems = this.data.list.length > 0;
    this.setData({ loading: true, loadError: false });

    try {
      let listRes: any = null;
      let countRes: any = null;

      await Promise.all([
        notificationApi
          .getList({ page: 1, page_size: PAGE_SIZE })
          .then((res) => {
            listRes = res;
          })
          .catch(() => {
            listRes = null;
          }),
        notificationApi
          .getUnreadCount()
          .then((res) => {
            countRes = res;
          })
          .catch(() => {
            countRes = null;
          }),
      ]);

      if (!listRes || !Array.isArray(listRes.items)) {
        throw new Error('NOTIFICATION_LIST_FAILED');
      }

      const rawItems: any[] = listRes.items;
      const mapped: NotificationItem[] = rawItems.map(mapNotification);
      const hasMore = resolveHasMore(listRes, mapped.length, PAGE_SIZE, rawItems.length, 1);
      const unreadCount =
        countRes && typeof countRes.unread_count === 'number'
          ? countRes.unread_count
          : mapped.filter((item) => !item.isRead).length;

      this.setData({
        list: mapped,
        page: 1,
        hasMore,
        unreadCount,
        unreadText: formatUnreadText(unreadCount),
        loaded: true,
        loadError: false,
      });
    } catch {
      this.setData({
        loaded: true,
        loadError: !hadItems,
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  async refreshUnread(): Promise<void> {
    try {
      const res: any = await notificationApi.getUnreadCount();
      if (res && typeof res.unread_count === 'number') {
        this.setData({
          unreadCount: res.unread_count,
          unreadText: formatUnreadText(res.unread_count),
        });
      }
    } catch {
      // 未读数刷新失败时保持现有显示
    }
  },

  async loadMore(): Promise<void> {
    if (
      !this.data.loggedIn ||
      this.data.loading ||
      this.data.loadingMore ||
      !this.data.hasMore
    ) {
      return;
    }

    const nextPage = this.data.page + 1;
    this.setData({ loadingMore: true });

    try {
      const res: any = await notificationApi.getList({
        page: nextPage,
        page_size: PAGE_SIZE,
      });
      if (!res || !Array.isArray(res.items)) {
        throw new Error('NOTIFICATION_LIST_FAILED');
      }
      const rawItems: any[] = res.items;
      const mapped: NotificationItem[] = rawItems.map(mapNotification);
      const list = this.data.list.concat(mapped);
      const hasMore = resolveHasMore(res, list.length, PAGE_SIZE, rawItems.length, nextPage);
      this.setData({
        list,
        page: nextPage,
        hasMore,
      });
    } catch {
      wx.showToast({ title: '加载失败，请稍后重试', icon: 'none' });
    } finally {
      this.setData({ loadingMore: false });
    }
  },

  async onMarkAllRead(): Promise<void> {
    if (this.data.markingAll) return;
    if (this.data.unreadCount === 0) {
      wx.showToast({ title: '暂无未读消息', icon: 'none' });
      return;
    }

    this.setData({ markingAll: true });
    try {
      await notificationApi.markAllRead();
      const list = this.data.list.map((item) =>
        item.isRead ? item : { ...item, isRead: true }
      );
      this.setData({
        list,
        unreadCount: 0,
        unreadText: formatUnreadText(0),
        markingAll: false,
      });
      wx.showToast({ title: '已全部标为已读', icon: 'success' });
    } catch {
      this.setData({ markingAll: false });
      wx.showToast({ title: '操作失败，请稍后重试', icon: 'none' });
    }
  },

  applyItemRead(index: number): void {
    const target = this.data.list[index];
    if (!target || target.isRead) return;
    const list = this.data.list.slice();
    list[index] = { ...target, isRead: true };
    const unreadCount = Math.max(0, this.data.unreadCount - 1);
    this.setData({
      list,
      unreadCount,
      unreadText: formatUnreadText(unreadCount),
    });
  },

  async onItemTap(e: TapDatasetEvent): Promise<void> {
    if (this.data.handlingTap) return;
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.list[index];
    if (!item) return;

    this.setData({ handlingTap: true });
    try {
      if (!item.isRead) {
        try {
          await notificationApi.markRead(item.id);
          this.applyItemRead(index);
        } catch {
          // 标记已读失败不阻断后续跳转
        }
      }
      await this.navigateByBusinessType(item);
    } finally {
      this.setData({ handlingTap: false });
    }
  },

  async navigateByBusinessType(item: NotificationItem): Promise<void> {
    if (item.businessType === 'visit_reservation') {
      if (!item.visitReservationId) {
        showActionError('关联的参观预约不存在');
        return;
      }
      this.navigateTo(`/pages/visit/reservation-detail/index?id=${item.visitReservationId}`);
      return;
    }

    if (item.businessType === 'specimen_borrowing') {
      if (!item.specimenBorrowingId) {
        showActionError('关联的标本借用记录不存在');
        return;
      }
      this.navigateTo(`/pages/borrowing/detail/index?id=${item.specimenBorrowingId}`);
      return;
    }

    if (item.businessType === 'activity_registration') {
      if (!item.activityRegistrationId) {
        showActionError('关联的活动报名记录不存在');
        return;
      }
      try {
        const detail: any = await activityApi.getRegistrationDetail(
          item.activityRegistrationId
        );
        const activityId = resolveActivityId(detail);
        if (!activityId) {
          showActionError('关联的活动不存在或已下架');
          return;
        }
        this.navigateTo(`/pages/activity/detail/index?id=${activityId}`);
      } catch {
        showActionError('获取活动信息失败，请稍后重试');
      }
      return;
    }

    showActionError('该通知暂不支持跳转查看');
  },

  navigateTo(url: string): void {
    wx.navigateTo({
      url,
      fail: () => {
        wx.showToast({ title: '页面跳转失败，请稍后重试', icon: 'none' });
      },
    });
  },
});
