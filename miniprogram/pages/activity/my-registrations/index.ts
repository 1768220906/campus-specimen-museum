import { activityApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import {
  ACTIVITY_REG_STATUS_MAP,
  formatDateTime,
  resolveMediaUrl,
} from '../../../utils/format';

const TABS = [
  { value: '', label: '全部' },
  { value: 'pending_review', label: '待审核' },
  { value: 'approved', label: '报名成功' },
  { value: 'attended', label: '已参加' },
  { value: 'rejected', label: '未通过' },
  { value: 'cancelled', label: '已取消' },
  { value: 'no_show', label: '未到场' },
];

function formatActivityTime(startRaw: any, endRaw: any): string {
  const startText = formatDateTime(startRaw);
  const endText = formatDateTime(endRaw);
  if (startText === '-' && endText === '-') return '时间待定';
  if (endText === '-') return startText;
  if (startText === '-') return endText;
  if (startText.slice(0, 10) === endText.slice(0, 10)) {
    return `${startText} - ${endText.slice(11)}`;
  }
  return `${startText} - ${endText}`;
}

function normalizeRegistration(item: any): Record<string, any> {
  const raw = item || {};
  const activity = raw.activity || {};
  const status = raw.status || 'pending_review';
  const statusMeta = ACTIVITY_REG_STATUS_MAP[status] || { label: status, tone: 'muted' };
  const activityId =
    raw.activity_id !== undefined && raw.activity_id !== null
      ? raw.activity_id
      : (activity.id !== undefined && activity.id !== null ? activity.id : '');
  const coverPath =
    activity.cover_url ||
    activity.cover_image_url ||
    activity.cover_image ||
    activity.cover ||
    raw.activity_cover_url ||
    '';
  const startRaw =
    activity.start_time ||
    activity.start_at ||
    activity.startTime ||
    raw.activity_start_time ||
    raw.start_time ||
    '';
  const endRaw =
    activity.end_time ||
    activity.end_at ||
    activity.endTime ||
    raw.activity_end_time ||
    raw.end_time ||
    '';

  return {
    id: raw.id,
    activity_id: activityId,
    activity_title: activity.title || activity.name || raw.activity_title || '科普活动',
    activity_time_text: formatActivityTime(startRaw, endRaw),
    activity_location:
      activity.location ||
      activity.venue ||
      activity.address ||
      raw.activity_location ||
      raw.location ||
      '地点待定',
    activity_cover: resolveMediaUrl(coverPath),
    status_label: statusMeta.label,
    status_tone: statusMeta.tone,
    can_cancel: status === 'pending_review' || status === 'approved',
  };
}

Page({
  data: {
    tabs: TABS,
    activeStatus: '',
    list: [] as any[],
    page: 1,
    pageSize: 10,
    total: 0,
    hasMore: false,
    loading: false,
    loadingMore: false,
    hasLoaded: false,
    loggedIn: false,
    loadSeq: 0,
  },

  onLoad() {
    if (!authStore.requireLogin('/pages/activity/my-registrations/index')) return;
    this.setData({ loggedIn: true });
    this.loadList(true);
  },

  onShow() {
    if (!this.data.loggedIn) {
      if (authStore.isLoggedIn()) {
        this.setData({ loggedIn: true });
        this.loadList(true);
      }
      return;
    }
    if (this.data.hasLoaded) {
      this.loadList(true);
    }
  },

  async onPullDownRefresh() {
    if (!authStore.isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    if (!this.data.loggedIn) {
      this.setData({ loggedIn: true });
    }
    await this.loadList(true);
    wx.stopPullDownRefresh();
  },

  onReachBottom() {
    if (!this.data.loggedIn) return;
    this.loadList(false);
  },

  async loadList(reset: boolean) {
    if (!reset && (this.data.loading || this.data.loadingMore || !this.data.hasMore)) {
      return;
    }
    const seq = this.data.loadSeq + 1;
    const targetPage = reset ? 1 : this.data.page + 1;
    const statusFilter = this.data.activeStatus;

    this.setData({
      loadSeq: seq,
      loading: reset,
      loadingMore: !reset,
    });

    try {
      const params: Record<string, any> = {
        page: targetPage,
        page_size: this.data.pageSize,
      };
      if (statusFilter) {
        params.status = statusFilter;
      }

      const res: any = await activityApi.getMyRegistrations(params);
      if (seq !== this.data.loadSeq) return;

      const rawItems: any[] = Array.isArray(res && res.items)
        ? res.items
        : (Array.isArray(res && res.list)
          ? res.list
          : (Array.isArray(res && res.results) ? res.results : []));
      const items = rawItems.map(normalizeRegistration);
      const rawTotal = res && (res.total !== undefined ? res.total : res.count);
      const totalNumber = Number(rawTotal);
      const hasTotal = rawTotal !== undefined && rawTotal !== null && Number.isFinite(totalNumber);
      const nextList = reset ? items : this.data.list.concat(items);

      let hasMore: boolean;
      if (res && typeof res.has_more === 'boolean') {
        hasMore = res.has_more;
      } else if (res && typeof res.has_next === 'boolean') {
        hasMore = res.has_next;
      } else if (hasTotal) {
        hasMore = targetPage * this.data.pageSize < totalNumber;
      } else {
        hasMore = rawItems.length >= this.data.pageSize;
      }

      this.setData({
        list: nextList,
        page: targetPage,
        total: hasTotal ? totalNumber : nextList.length,
        hasMore,
        loading: false,
        loadingMore: false,
        hasLoaded: true,
      });
    } catch (err: any) {
      if (seq !== this.data.loadSeq) return;
      this.setData({
        loading: false,
        loadingMore: false,
        hasLoaded: true,
      });
      wx.showToast({
        title: (err && err.message) || '加载失败，请稍后重试',
        icon: 'none',
      });
    }
  },

  onTabTap(e: any) {
    const status = String(e.currentTarget.dataset.status || '');
    if (status === this.data.activeStatus) return;
    this.setData({
      activeStatus: status,
      list: [],
      page: 1,
      total: 0,
      hasMore: false,
      hasLoaded: false,
    });
    this.loadList(true);
  },

  onCardTap(e: any) {
    const activityId = e.currentTarget.dataset.activityId;
    if (!activityId) return;
    wx.navigateTo({ url: `/pages/activity/detail/index?id=${activityId}` });
  },

  onCancel(e: any) {
    const id = Number(e.currentTarget.dataset.id);
    if (!id) return;
    wx.showModal({
      title: '取消报名',
      content: '确定要取消该活动报名吗？取消后名额可能无法恢复。',
      confirmText: '取消报名',
      confirmColor: '#BA1A1A',
      success: (modalRes) => {
        if (!modalRes.confirm) return;
        this.doCancel(id);
      },
    });
  },

  async doCancel(id: number) {
    wx.showLoading({ title: '取消中...', mask: true });
    try {
      await activityApi.cancelRegistration(id);
      wx.hideLoading();
      wx.showToast({ title: '已取消报名', icon: 'success' });
      await this.loadList(true);
    } catch (err: any) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || '取消报名失败，请稍后重试',
        icon: 'none',
      });
    }
  },
});
