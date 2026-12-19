import { notificationApi, activityApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import { formatDateTime } from '../../../utils/format';

const PAGE_SIZE = 10;

const TYPE_META: Record<string, { label: string; tone: string }> = {
  visit_reservation: { label: '参观预约', tone: 'primary' },
  specimen_borrowing: { label: '标本借用', tone: 'warning' },
  activity_registration: { label: '活动报名', tone: 'success' },
  activity: { label: '科普活动', tone: 'success' },
  announcement: { label: '公告通知', tone: 'primary' },
  system: { label: '系统消息', tone: 'muted' },
  notice: { label: '系统消息', tone: 'muted' },
};

function normalizeItem(item: any) {
  const key = item.business_type || item.type || '';
  const meta = TYPE_META[key] || { label: item.type_label || '消息通知', tone: 'muted' };
  const isUnread = item.is_read === undefined ? !item.read_at : !item.is_read;
  return {
    ...item,
    _unread: isUnread,
    _time: formatDateTime(item.created_at),
    _typeLabel: item.type_label || meta.label,
    _typeTone: meta.tone,
  };
}

let actionLock = false;

Page({
  data: {
    loggedIn: false,
    loaded: false,
    list: [] as any[],
    page: 1,
    hasMore: false,
    loading: false,
    loadingMore: false,
    unreadCount: 0,
    markingAll: false,
  },

  onShow() {
    const loggedIn = authStore.isLoggedIn();
    if (!loggedIn) {
      this.setData({
        loggedIn: false,
        loaded: false,
        list: [],
        page: 1,
        hasMore: false,
        unreadCount: 0,
      });
      return;
    }
    const needLoad = !this.data.loggedIn || !this.data.loaded;
    this.setData({ loggedIn: true });
    if (needLoad) {
      this.refreshAll();
    }
  },

  onPullDownRefresh() {
    if (!authStore.isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    if (this.data.loading) {
      wx.stopPullDownRefresh();
      return;
    }
    this.refreshAll();
  },

  onReachBottom() {
    if (
      !this.data.loggedIn ||
      !this.data.hasMore ||
      this.data.loadingMore ||
      this.data.loading
    ) {
      return;
    }
    this.loadList(false);
  },

  onGoLogin() {
    authStore.requireLogin('/pages/notification/list/index');
  },

  async refreshAll() {
    this.setData({ loading: true });
    try {
      await Promise.all([this.loadList(true), this.loadUnreadCount()]);
    } finally {
      this.setData({ loading: false, loaded: true });
      wx.stopPullDownRefresh();
    }
  },

  async loadUnreadCount() {
    try {
      const res: any = await notificationApi.getUnreadCount();
      const count = Number(res && res.unread_count) || 0;
      this.setData({ unreadCount: count > 0 ? count : 0 });
    } catch {
      // silent
    }
  },

  async loadList(reset: boolean) {
    const targetPage = reset ? 1 : this.data.page + 1;
    if (reset) {
      this.setData({ loading: true });
    } else {
      this.setData({ loadingMore: true });
    }
    try {
      const res: any = await notificationApi.getList({
        page: targetPage,
        page_size: PAGE_SIZE,
      });
      const rawItems: any[] = res && Array.isArray(res.items) ? res.items : [];
      const items = rawItems.map(normalizeItem);
      const prev = reset ? [] : this.data.list;
      const merged = prev.concat(items);
      const total = res && typeof res.total === 'number' ? res.total : -1;
      let hasMore = false;
      if (res && typeof res.has_more === 'boolean') {
        hasMore = res.has_more;
      } else if (res && typeof res.total_pages === 'number') {
        hasMore = targetPage < res.total_pages;
      } else {
        hasMore = items.length >= PAGE_SIZE && (total < 0 || merged.length < total);
      }
      this.setData({
        list: merged,
        page: targetPage,
        hasMore,
      });
    } catch {
      if (reset) {
        this.setData({ list: [], page: 1, hasMore: false });
      }
    } finally {
      if (reset) {
        this.setData({ loading: false });
      } else {
        this.setData({ loadingMore: false });
      }
    }
  },

  async onMarkAllRead() {
    if (this.data.markingAll) return;
    if (!this.data.loggedIn) {
      this.onGoLogin();
      return;
    }
    if (this.data.unreadCount <= 0) {
      wx.showToast({ title: '暂无未读消息', icon: 'none' });
      return;
    }
    this.setData({ markingAll: true });
    try {
      await notificationApi.markAllRead();
      const list = this.data.list.map((item: any) => ({
        ...item,
        is_read: true,
        _unread: false,
      }));
      this.setData({ list, unreadCount: 0 });
      wx.showToast({ title: '已全部标为已读', icon: 'success' });
    } catch {
      // request layer handles error feedback
    } finally {
      this.setData({ markingAll: false });
    }
  },

  onItemTap(e: WechatMiniprogram.TouchEvent) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.list[index];
    if (!item) return;
    this.handleItemTap(item, index);
  },

  async handleItemTap(item: any, index: number) {
    if (actionLock) return;
    actionLock = true;
    try {
      if (item._unread) {
        try {
          await notificationApi.markRead(item.id);
          const list = this.data.list.slice();
          if (list[index] && list[index].id === item.id) {
            list[index] = { ...list[index], is_read: true, _unread: false };
            this.setData({
              list,
              unreadCount: Math.max(0, this.data.unreadCount - 1),
            });
          }
        } catch {
          // keep going even if marking read failed
        }
      }
      await this.navigateByBusiness(item);
    } finally {
      actionLock = false;
    }
  },

  async navigateByBusiness(item: any) {
    const type = item.business_type;

    if (type === 'visit_reservation') {
      const id = item.visit_reservation_id;
      if (!id) {
        wx.showToast({ title: '缺少预约信息', icon: 'none' });
        return;
      }
      wx.navigateTo({ url: `/pages/visit/reservation-detail/index?id=${id}` });
      return;
    }

    if (type === 'specimen_borrowing') {
      const id = item.specimen_borrowing_id;
      if (!id) {
        wx.showToast({ title: '缺少借用信息', icon: 'none' });
        return;
      }
      wx.navigateTo({ url: `/pages/borrowing/detail/index?id=${id}` });
      return;
    }

    if (type === 'activity_registration') {
      const regId = item.activity_registration_id;
      if (!regId) {
        wx.showToast({ title: '缺少报名信息', icon: 'none' });
        return;
      }
      try {
        const detail: any = await activityApi.getRegistrationDetail(Number(regId));
        const activityId =
          detail && (detail.activity_id || (detail.activity && detail.activity.id));
        if (!activityId) {
          wx.showToast({ title: '活动信息不存在', icon: 'none' });
          return;
        }
        wx.navigateTo({ url: `/pages/activity/detail/index?id=${activityId}` });
      } catch {
        wx.showToast({ title: '获取活动信息失败', icon: 'none' });
      }
    }
  },
});
