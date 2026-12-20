import { activityApi, articleApi } from '../../services/api';
import {
  resolveMediaUrl,
  formatDate,
  formatDateTime,
  ACTIVITY_CATEGORY_MAP,
} from '../../utils/format';

function extractCover(item: any): string {
  if (item.cover_url) return item.cover_url;
  if (item.cover_image_url) return item.cover_image_url;
  if (item.cover_image) return item.cover_image;
  if (item.cover) return item.cover;
  if (item.image_url) return item.image_url;
  if (Array.isArray(item.images) && item.images.length) {
    const first = item.images[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object') {
      return first.image_url || first.url || first.path || '';
    }
  }
  if (item.cover_image_path) return item.cover_image_path;
  return '';
}

function extractArray(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== 'object') return [];
  if (Array.isArray(res.items)) return res.items;
  if (Array.isArray(res.list)) return res.list;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.records)) return res.records;
  return [];
}

function normalizeActivity(item: any, index: number) {
  const categoryRaw = item.category;
  const category =
    typeof categoryRaw === 'string' ? categoryRaw : item.category_code || (categoryRaw && categoryRaw.code) || '';
  const startRaw = item.start_time || item.activity_time || item.start_at || item.date;
  const capacity = item.capacity != null ? Number(item.capacity) : null;
  const registeredRaw =
    item.registered_count != null
      ? item.registered_count
      : item.enrolled_count != null
        ? item.enrolled_count
        : item.registration_count;
  const quotaText =
    capacity != null && capacity > 0
      ? `${registeredRaw != null ? Number(registeredRaw) : 0}/${capacity} 人`
      : '';
  return {
    id: item.id != null ? item.id : item.activity_id != null ? item.activity_id : `act-${index}`,
    title: item.title || item.name || '未命名活动',
    categoryLabel:
      ACTIVITY_CATEGORY_MAP[category] ||
      item.category_name ||
      item.category_label ||
      (categoryRaw && typeof categoryRaw === 'object' ? categoryRaw.name : '') ||
      '科普活动',
    timeText: formatDateTime(startRaw),
    location: item.location || item.venue || item.place || '校园标本馆',
    cover: resolveMediaUrl(extractCover(item)),
    summary: item.summary || item.description || item.intro || '',
    quotaText,
  };
}

function normalizeArticle(item: any, index: number) {
  const categoryRaw = item.category;
  const viewCountRaw =
    item.view_count != null
      ? item.view_count
      : item.views != null
        ? item.views
        : item.read_count;
  return {
    id: item.id != null ? item.id : item.article_id != null ? item.article_id : `art-${index}`,
    title: item.title || item.name || '未命名文章',
    summary: item.summary || item.description || item.excerpt || item.intro || '',
    cover: resolveMediaUrl(extractCover(item)),
    categoryLabel:
      item.category_name ||
      item.category_label ||
      (categoryRaw && typeof categoryRaw === 'object' ? categoryRaw.name : categoryRaw) ||
      '科普文章',
    date: formatDate(item.published_at || item.publish_time || item.created_at),
    viewText: viewCountRaw != null ? `${viewCountRaw} 阅读` : '',
  };
}

Page({
  data: {
    loading: true,
    initialized: false,
    error: false,
    activeTab: 'activity',
    activities: [] as any[],
    articles: [] as any[],
  },

  onLoad() {
    this.loadData();
  },

  onPullDownRefresh() {
    this.loadData().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  async loadData() {
    this.setData({ loading: true, error: false });
    try {
      const [activityRes, articleRes] = await Promise.all([
        activityApi.getList(),
        articleApi.getList({ page: 1, page_size: 4 }),
      ]);
      const activityRaw = extractArray(activityRes).slice(0, 10);
      const articleRaw = extractArray(articleRes).slice(0, 4);
      this.setData({
        loading: false,
        initialized: true,
        error: false,
        activities: activityRaw.map(normalizeActivity),
        articles: articleRaw.map(normalizeArticle),
      });
    } catch (e) {
      this.setData({
        loading: false,
        initialized: true,
        error: true,
      });
    }
  },

  onRetry() {
    this.setData({ initialized: false });
    this.loadData();
  },

  onTabChange(e: any) {
    const tab = e.currentTarget.dataset.tab === 'article' ? 'article' : 'activity';
    if (tab === this.data.activeTab) return;
    this.setData({ activeTab: tab });
  },

  goArticleList() {
    wx.navigateTo({ url: '/pages/article/list/index' });
  },

  onActivityTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id === null || id === undefined || id === '') return;
    wx.navigateTo({ url: `/pages/activity/detail/index?id=${id}` });
  },

  onArticleTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id === null || id === undefined || id === '') return;
    wx.navigateTo({ url: `/pages/article/detail/index?id=${id}` });
  },
});
