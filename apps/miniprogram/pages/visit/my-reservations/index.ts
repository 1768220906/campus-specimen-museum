import { visitApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import { formatDate, RESERVATION_STATUS_MAP } from '../../../utils/format';

interface StatusTab {
  label: string;
  value: string;
}

interface ReservationCard {
  id: number;
  reservation_no: string;
  visit_date: string;
  slotText: string;
  party_size: number;
  status: string;
  statusLabel: string;
  statusTone: string;
  canCancel: boolean;
}

const STATUS_TABS: StatusTab[] = [
  { label: '全部', value: '' },
  { label: '待审核', value: 'pending_review' },
  { label: '已通过', value: 'approved' },
  { label: '已到馆', value: 'visited' },
  { label: '已取消', value: 'cancelled' },
];

let listRequestSeq = 0;

function shortClock(value: any): string {
  const text = String(value || '').trim();
  if (!text) return '';
  const match = text.match(/(\d{1,2}:\d{2})/);
  return match ? match[1] : text;
}

function buildSlotText(raw: any): string {
  const item = raw || {};
  const slotObj =
    item.time_slot && typeof item.time_slot === 'object'
      ? item.time_slot
      : item.slot && typeof item.slot === 'object'
        ? item.slot
        : {};
  const name = String(
    item.slot_name ||
      item.time_slot_name ||
      (typeof item.slot === 'string' ? item.slot : '') ||
      slotObj.slot_name ||
      slotObj.name ||
      ''
  ).trim();
  const start = shortClock(item.start_time || slotObj.start_time);
  const end = shortClock(item.end_time || slotObj.end_time);
  let range = String(item.slot_time || item.time_range || slotObj.time_range || slotObj.slot_time || '').trim();
  if (!range && start && end) range = `${start}-${end}`;
  else if (!range) range = start || end || '';
  const parts: string[] = [];
  if (name) parts.push(name);
  if (range && (!name || name.indexOf(range) === -1)) parts.push(range);
  return parts.join(' ') || '-';
}

function mapReservation(raw: any): ReservationCard {
  const item = raw || {};
  const status = String(item.status || '');
  const statusMeta = RESERVATION_STATUS_MAP[status] || {
    label: String(item.status_label || status || '未知状态'),
    tone: 'muted',
  };
  const idNum = Number(item.id ?? item.reservation_id);
  const partyNum = Number(item.party_size ?? item.people_count ?? item.persons ?? 0);
  return {
    id: Number.isFinite(idNum) ? idNum : 0,
    reservation_no: String(item.reservation_no || item.no || '-'),
    visit_date: formatDate(item.visit_date || item.date || ''),
    slotText: buildSlotText(item),
    party_size: Number.isFinite(partyNum) ? partyNum : 0,
    status,
    statusLabel: statusMeta.label,
    statusTone: statusMeta.tone,
    canCancel: status === 'pending_review' || status === 'approved',
  };
}

Page({
  data: {
    loggedIn: false,
    tabs: STATUS_TABS,
    activeStatus: '',
    list: [] as ReservationCard[],
    page: 1,
    pageSize: 10,
    total: 0,
    hasMore: true,
    loading: false,
    loadingMore: false,
    loaded: false,
    cancellingId: null as number | null,
  },

  onShow() {
    const loggedIn = authStore.isLoggedIn();
    if (!loggedIn) {
      listRequestSeq += 1;
      this.setData({
        loggedIn: false,
        list: [],
        page: 1,
        total: 0,
        hasMore: false,
        loading: false,
        loadingMore: false,
        loaded: true,
        cancellingId: null,
      });
      return;
    }
    this.setData({ loggedIn: true });
    this.loadList(true);
  },

  async loadList(reset: boolean) {
    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false, list: [], loading: false, loadingMore: false });
      return;
    }
    if (!reset && (this.data.loading || this.data.loadingMore || !this.data.hasMore)) return;

    const seq = ++listRequestSeq;
    const page = reset ? 1 : this.data.page + 1;
    if (reset) {
      this.setData({ loading: true, loadingMore: false });
    } else {
      this.setData({ loadingMore: true });
    }

    const params: Record<string, any> = {
      page,
      page_size: this.data.pageSize,
    };
    if (this.data.activeStatus) params.status = this.data.activeStatus;

    try {
      const res: any = await visitApi.getMyReservations(params);
      if (seq !== listRequestSeq) return;

      let rawItems: any[] = [];
      if (Array.isArray(res)) rawItems = res;
      else if (res && Array.isArray(res.items)) rawItems = res.items;
      else if (res && Array.isArray(res.list)) rawItems = res.list;
      else if (res && Array.isArray(res.data)) rawItems = res.data;
      else if (res && res.data && Array.isArray(res.data.items)) rawItems = res.data.items;

      const mapped = rawItems.map((item) => mapReservation(item));
      const list = reset ? mapped : this.data.list.concat(mapped);
      const source = res && typeof res === 'object' ? res : {};
      const totalRaw = source.total ?? source.count ?? source.total_count;
      const totalNum = Number(totalRaw);
      const total = Number.isFinite(totalNum) ? totalNum : list.length;

      let hasMore: boolean;
      if (typeof source.has_more === 'boolean') {
        hasMore = source.has_more;
      } else if (source.total_pages !== undefined && source.total_pages !== null) {
        hasMore = page < Number(source.total_pages);
      } else if (totalRaw !== undefined && totalRaw !== null) {
        hasMore = list.length < total;
      } else {
        hasMore = rawItems.length >= this.data.pageSize;
      }

      this.setData({
        list,
        page,
        total,
        hasMore,
        loading: false,
        loadingMore: false,
        loaded: true,
      });
    } catch (err: any) {
      if (seq !== listRequestSeq) return;
      this.setData({ loading: false, loadingMore: false, loaded: true });
      wx.showToast({ title: (err && err.message) || '预约列表加载失败', icon: 'none' });
    }
  },

  async onPullDownRefresh() {
    if (!authStore.isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    await this.loadList(true);
    wx.stopPullDownRefresh();
  },

  onReachBottom() {
    this.loadList(false);
  },

  onTabTap(e: any) {
    const status = String((e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.status) ?? '');
    if (status === this.data.activeStatus) return;
    this.setData({
      activeStatus: status,
      list: [],
      page: 1,
      total: 0,
      hasMore: true,
      loaded: false,
    });
    this.loadList(true);
  },

  onGoLogin() {
    authStore.requireLogin('/pages/visit/my-reservations/index');
  },

  onGoBooking() {
    wx.navigateTo({ url: '/pages/visit/booking/index' });
  },

  onCardTap(e: any) {
    const id = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    if (!Number.isFinite(id) || id <= 0) return;
    wx.navigateTo({ url: `/pages/visit/reservation-detail/index?id=${id}` });
  },

  onCancelTap(e: any) {
    if (this.data.cancellingId !== null) return;
    const id = Number(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    const item = this.data.list.find((entry) => entry.id === id);
    if (!item || !item.canCancel) return;
    this.confirmCancel(item);
  },

  confirmCancel(item: ReservationCard) {
    wx.showModal({
      title: '取消预约',
      content: `确定取消 ${item.visit_date} 的参观预约吗？取消后名额将释放。`,
      confirmText: '确认取消',
      cancelText: '再想想',
      confirmColor: '#BA1A1A',
      success: (res) => {
        if (res.confirm) {
          this.doCancel(item.id);
        }
      },
    });
  },

  async doCancel(id: number) {
    if (this.data.cancellingId !== null) return;
    this.setData({ cancellingId: id });
    try {
      await visitApi.cancel(id);
      wx.showToast({ title: '已取消预约', icon: 'success' });
      this.setData({ cancellingId: null });
      await this.loadList(true);
    } catch (err: any) {
      this.setData({ cancellingId: null });
      wx.showToast({ title: (err && err.message) || '取消预约失败', icon: 'none' });
    }
  },
});
