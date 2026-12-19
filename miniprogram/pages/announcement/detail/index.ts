import { announcementApi } from '../../../services/api';
import { ANNOUNCEMENT_CATEGORY_MAP, formatDateTime } from '../../../utils/format';

interface AnnouncementDetail {
  id: number;
  title: string;
  category: string;
  categoryLabel: string;
  publisher: string;
  publishedAt: string;
  viewCount: number;
  isPinned: boolean;
  content: string;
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

function normalizeDetail(raw: any): AnnouncementDetail {
  const data = raw || {};
  const category = data.category ? String(data.category) : '';
  const categoryLabel = data.category_label || ANNOUNCEMENT_CATEGORY_MAP[category] || '公告';

  return {
    id: Number(data.id) || 0,
    title: data.title || '未命名公告',
    category,
    categoryLabel: String(categoryLabel),
    publisher: data.publisher || data.publish_unit || data.publisher_name || data.source || '博物馆',
    publishedAt: formatDateTime(data.published_at),
    viewCount: Number(data.view_count) || 0,
    isPinned: Boolean(data.is_pinned || data.pinned || data.top),
    content: data.content || '',
  };
}

Page({
  data: {
    announcementId: 0,
    announcement: null as AnnouncementDetail | null,
    loading: true,
    error: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options && options.id);
    if (!Number.isFinite(id) || id <= 0) {
      this.setData({ loading: false, error: '公告参数无效' });
      return;
    }
    this.setData({ announcementId: id });
    this.loadDetail();
  },

  onPullDownRefresh() {
    if (this.data.announcementId > 0) {
      this.loadDetail();
    } else {
      wx.stopPullDownRefresh();
    }
  },

  async loadDetail() {
    const id = this.data.announcementId;
    if (!id) {
      return;
    }
    this.setData({ loading: true, error: '' });
    try {
      const res = await announcementApi.getDetail(id);
      const announcement = normalizeDetail(res);
      this.setData({ announcement, loading: false, error: '' });
      wx.setNavigationBarTitle({ title: '公告详情' });
    } catch (err) {
      this.setData({
        loading: false,
        error: getErrorMessage(err, '公告加载失败，请稍后重试'),
      });
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  onRetry() {
    if (this.data.announcementId > 0) {
      this.loadDetail();
    }
  },
});
