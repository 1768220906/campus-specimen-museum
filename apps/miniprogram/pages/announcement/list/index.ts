import { announcementApi } from '../../../services/api';
import { ANNOUNCEMENT_CATEGORY_MAP, formatDate } from '../../../utils/format';

interface CategoryTab {
  value: string;
  label: string;
}

interface AnnouncementCard {
  id: number;
  title: string;
  category: string;
  categoryLabel: string;
  publisher: string;
  publishedAt: string;
  viewCount: number;
  isPinned: boolean;
}

const PAGE_SIZE = 10;

function buildCategoryTabs(): CategoryTab[] {
  const tabs: CategoryTab[] = [{ value: '', label: '全部' }];
  Object.keys(ANNOUNCEMENT_CATEGORY_MAP).forEach((key) => {
    tabs.push({ value: key, label: ANNOUNCEMENT_CATEGORY_MAP[key] });
  });
  return tabs;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return fallback;
}

function normalizeAnnouncement(raw: any): AnnouncementCard {
  const data = raw || {};
  const category = data.category ? String(data.category) : '';
  const categoryLabel = data.category_label || ANNOUNCEMENT_CATEGORY_MAP[category] || '公告';

  return {
    id: Number(data.id) || 0,
    title: data.title || '未命名公告',
    category,
    categoryLabel: String(categoryLabel),
    publisher: data.publisher || data.publish_unit || data.publisher_name || data.source || '博物馆',
    publishedAt: formatDate(data.published_at),
    viewCount: Number(data.view_count) || 0,
    isPinned: Boolean(data.is_pinned || data.pinned || data.top),
  };
}

Page({
  data: {
    categories: buildCategoryTabs(),
    activeCategory: '',
    announcements: [] as AnnouncementCard[],
    page: 1,
    total: 0,
    hasMore: true,
    loading: true,
    loadingMore: false,
    error: '',
    reqSeq: 0,
  },

  onLoad() {
    this.loadList(true, false);
  },

  onPullDownRefresh() {
    this.loadList(true, true);
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      this.loadList(false, false);
    }
  },

  async loadList(reset: boolean, keepList: boolean) {
    if (!reset && (this.data.loading || this.data.loadingMore || !this.data.hasMore)) {
      return;
    }

    const page = reset ? 1 : this.data.page + 1;
    const seq = reset ? this.data.reqSeq + 1 : this.data.reqSeq;

    if (reset) {
      this.setData({
        reqSeq: seq,
        loading: !keepList || this.data.announcements.length === 0,
        error: '',
        page: 1,
        hasMore: true,
        loadingMore: false,
        announcements: keepList ? this.data.announcements : [],
      });
    } else {
      this.setData({ loadingMore: true });
    }

    const params: Record<string, any> = { page, page_size: PAGE_SIZE };
    if (this.data.activeCategory) {
      params.category = this.data.activeCategory;
    }

    try {
      const res = await announcementApi.getList(params);
      if (seq !== this.data.reqSeq) {
        return;
      }

      const data = res as any;
      const rawItems: any[] = data && Array.isArray(data.items)
        ? data.items
        : data && Array.isArray(data.list)
          ? data.list
          : [];
      const cards = rawItems.map((item: any) => normalizeAnnouncement(item));
      const accumulated = (reset ? 0 : this.data.announcements.length) + cards.length;

      const rawTotal = Number(data && data.total);
      const hasTotal =
        Boolean(data) &&
        data.total !== undefined &&
        data.total !== null &&
        Number.isFinite(rawTotal);
      const total = hasTotal ? rawTotal : accumulated;

      let hasMore = cards.length > 0;
      if (data && typeof data.has_more === 'boolean') {
        hasMore = cards.length > 0 && data.has_more;
      } else if (hasTotal) {
        hasMore = cards.length > 0 && accumulated < rawTotal;
      } else {
        hasMore = cards.length >= PAGE_SIZE;
      }

      this.setData({
        announcements: reset ? cards : this.data.announcements.concat(cards),
        page,
        total,
        hasMore,
        loading: false,
        loadingMore: false,
      });
    } catch (err) {
      if (seq !== this.data.reqSeq) {
        return;
      }
      if (!reset) {
        this.setData({ loadingMore: false });
        wx.showToast({ title: getErrorMessage(err, '加载更多失败'), icon: 'none' });
      } else if (keepList && this.data.announcements.length > 0) {
        this.setData({ loading: false, loadingMore: false });
        wx.showToast({ title: getErrorMessage(err, '刷新失败，请稍后重试'), icon: 'none' });
      } else {
        this.setData({
          loading: false,
          loadingMore: false,
          error: getErrorMessage(err, '公告加载失败，请稍后重试'),
        });
      }
    } finally {
      if (reset) {
        wx.stopPullDownRefresh();
      }
    }
  },

  onSelectCategory(e: any) {
    const value = String(
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.value) || ''
    );
    if (value === this.data.activeCategory) {
      return;
    }
    this.setData({ activeCategory: value });
    this.loadList(true, false);
  },

  onRetry() {
    this.loadList(true, false);
  },

  onTapAnnouncement(e: any) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : 0);
    if (!Number.isFinite(id) || id <= 0) {
      return;
    }
    wx.navigateTo({ url: `/pages/announcement/detail/index?id=${id}` });
  },
});
