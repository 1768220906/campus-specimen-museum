import { borrowingApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import { BORROWING_STATUS_MAP, formatDate, resolveMediaUrl } from '../../../utils/format';

const TABS = [
  { value: '', label: '全部' },
  { value: 'pending_review', label: '待审核' },
  { value: 'pending_lend', label: '待借出' },
  { value: 'lent', label: '已借出' },
  { value: 'overdue', label: '已逾期' },
  { value: 'returned', label: '已归还' },
];

function normalizeBorrowing(item: any): Record<string, any> {
  const raw = item || {};
  const specimen = raw.specimen || {};
  const status = raw.status || 'pending_review';
  const statusMeta = BORROWING_STATUS_MAP[status] || { label: status, tone: 'muted' };
  const specimenId = raw.specimen_id !== undefined && raw.specimen_id !== null
    ? raw.specimen_id
    : (specimen.id !== undefined && specimen.id !== null ? specimen.id : '');
  const coverPath =
    specimen.cover_url ||
    specimen.cover_image_url ||
    specimen.cover_image ||
    specimen.cover ||
    raw.specimen_cover_url ||
    raw.cover_url ||
    '';

  return {
    id: raw.id,
    borrowing_no: raw.borrowing_no || raw.no || '',
    specimen_id: specimenId,
    specimen_name: specimen.name || raw.specimen_name || '未知标本',
    specimen_code: specimen.code || raw.specimen_code || '',
    cover_url: resolveMediaUrl(coverPath),
    request_quantity: raw.request_quantity !== undefined && raw.request_quantity !== null
      ? raw.request_quantity
      : (raw.quantity !== undefined && raw.quantity !== null ? raw.quantity : '-'),
    planned_date_text: formatDate(raw.planned_borrow_date),
    expected_date_text: formatDate(raw.expected_return_date),
    status_label: statusMeta.label,
    status_tone: statusMeta.tone,
    can_cancel: status === 'pending_review',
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
    if (!authStore.requireLogin('/pages/borrowing/list/index')) return;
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

      const res: any = await borrowingApi.getMyList(params);
      if (seq !== this.data.loadSeq) return;

      const rawItems: any[] = Array.isArray(res && res.items)
        ? res.items
        : (Array.isArray(res && res.list)
          ? res.list
          : (Array.isArray(res && res.results) ? res.results : []));
      const items = rawItems.map(normalizeBorrowing);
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
    const id = Number(e.currentTarget.dataset.id);
    if (!id) return;
    wx.navigateTo({ url: `/pages/borrowing/detail/index?id=${id}` });
  },

  onCancel(e: any) {
    const id = Number(e.currentTarget.dataset.id);
    if (!id) return;
    wx.showModal({
      title: '撤回申请',
      content: '确定要撤回这条借用申请吗？撤回后不可恢复。',
      confirmText: '撤回',
      confirmColor: '#BA1A1A',
      success: (modalRes) => {
        if (!modalRes.confirm) return;
        this.doCancel(id);
      },
    });
  },

  async doCancel(id: number) {
    wx.showLoading({ title: '撤回中...', mask: true });
    try {
      await borrowingApi.cancel(id);
      wx.hideLoading();
      wx.showToast({ title: '已撤回申请', icon: 'success' });
      await this.loadList(true);
    } catch (err: any) {
      wx.hideLoading();
      wx.showToast({
        title: (err && err.message) || '撤回失败，请稍后重试',
        icon: 'none',
      });
    }
  },
});
