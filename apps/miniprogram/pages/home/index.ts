import { homeApi } from '../../services/api';
import { appStore } from '../../store/app';
import {
  resolveMediaUrl,
  formatDate,
  formatDateTime,
  ACTIVITY_CATEGORY_MAP,
  ANNOUNCEMENT_CATEGORY_MAP,
} from '../../utils/format';

const DEFAULT_MUSEUM_NAME = '校园标本馆';
const DEFAULT_MUSEUM_SUBTITLE = '典藏校园草木 · 探索生命之美';

function toArray(value: any): any[] {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.items)) return value.items;
  return [];
}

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

function normalizeBanner(item: any, index: number) {
  const image = resolveMediaUrl(
    item.image_url || item.image || item.cover_image_url || item.cover || item.picture_url || ''
  );
  return {
    id: item.id != null ? item.id : `banner-${index}`,
    title: item.title || item.name || '',
    subtitle: item.subtitle || item.description || '',
    image,
    target_type: item.target_type || item.targetType || '',
    target_id: item.target_id != null ? item.target_id : item.targetId != null ? item.targetId : null,
    link_url: item.link_url || item.url || '',
  };
}

function normalizeAnnouncement(item: any, index: number) {
  const category = item.category || item.category_code || '';
  return {
    id: item.id != null ? item.id : item.announcement_id != null ? item.announcement_id : `ann-${index}`,
    title: item.title || item.name || '未命名公告',
    categoryLabel:
      ANNOUNCEMENT_CATEGORY_MAP[category] ||
      item.category_name ||
      item.category_label ||
      '公告',
    date: formatDate(
      item.published_at || item.publish_time || item.published_date || item.created_at
    ),
    isPinned: Boolean(item.is_pinned != null ? item.is_pinned : item.pinned),
  };
}

function normalizeSpecimen(item: any, index: number) {
  const availableQuantity = Number(
    item.available_quantity != null
      ? item.available_quantity
      : item.available_qty != null
        ? item.available_qty
        : item.stock != null
          ? item.stock
          : 0
  );
  const allowBorrow =
    item.allow_borrow != null
      ? Boolean(item.allow_borrow)
      : item.borrowable != null
        ? Boolean(item.borrowable)
        : true;
  const categoryName =
    item.category_name ||
    (item.category && typeof item.category === 'object' ? item.category.name : item.category) ||
    '馆藏标本';
  const canBorrow = allowBorrow && availableQuantity > 0;
  return {
    id: item.id != null ? item.id : item.specimen_id != null ? item.specimen_id : `sp-${index}`,
    name: item.name || item.common_name || item.title || '未命名标本',
    code: item.code || item.specimen_code || item.catalog_no || '-',
    scientificName: item.scientific_name || item.latin_name || '',
    cover: resolveMediaUrl(extractCover(item)),
    categoryName,
    canBorrow,
    availabilityText: canBorrow ? '可借阅' : '暂不可借',
  };
}

function normalizeActivity(item: any, index: number) {
  const category = item.category || item.category_code || '';
  return {
    id: item.id != null ? item.id : item.activity_id != null ? item.activity_id : `act-${index}`,
    title: item.title || item.name || '未命名活动',
    categoryLabel:
      ACTIVITY_CATEGORY_MAP[category] || item.category_name || item.category_label || '科普活动',
    timeText: formatDateTime(
      item.start_time || item.activity_time || item.start_at || item.date
    ),
    location: item.location || item.venue || item.place || '校园标本馆',
    cover: resolveMediaUrl(extractCover(item)),
    summary: item.summary || item.description || item.intro || '',
  };
}

Page({
  data: {
    loading: true,
    initialized: false,
    error: false,
    museumName: DEFAULT_MUSEUM_NAME,
    museumSubtitle: DEFAULT_MUSEUM_SUBTITLE,
    banners: [] as any[],
    announcements: [] as any[],
    hotSpecimens: [] as any[],
    activities: [] as any[],
    quickActions: [
      { key: 'booking', title: '参观预约', desc: '预约入馆时段', glyph: '馆' },
      { key: 'borrow', title: '借用标本', desc: '查看可借标本', glyph: '借' },
      { key: 'articles', title: '科普文章', desc: '探索自然知识', glyph: '文' },
      { key: 'announcements', title: '公告通知', desc: '最新馆内动态', glyph: '告' },
    ],
  },

  onLoad() {
    this.loadHome();
  },

  onPullDownRefresh() {
    this.loadHome().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  async loadHome() {
    this.setData({ loading: true, error: false });
    try {
      const res: any = (await homeApi.getHome()) || {};

      const museum = res.museum || res.museum_info || res.settings || res.profile || {};
      const museumName =
        museum.name || museum.museum_name || res.museum_name || DEFAULT_MUSEUM_NAME;
      const museumSubtitle =
        museum.slogan ||
        museum.subtitle ||
        museum.description ||
        res.museum_slogan ||
        DEFAULT_MUSEUM_SUBTITLE;

      const bannerSource = toArray(res.banners).length
        ? toArray(res.banners)
        : toArray(res.banner_list);
      const banners = bannerSource.map(normalizeBanner).slice(0, 6);

      const pinnedSource = toArray(res.pinned_announcements).map((item: any) => ({
        ...item,
        is_pinned: true,
      }));
      const baseAnnouncementSource = toArray(res.announcements).length
        ? toArray(res.announcements)
        : toArray(res.latest_announcements).length
          ? toArray(res.latest_announcements)
          : toArray(res.notices);
      const announcementSource = [...pinnedSource, ...baseAnnouncementSource];
      const seenAnnouncements: Record<string, boolean> = {};
      const dedupedAnnouncements = announcementSource.filter((item: any, idx: number) => {
        const key = String(
          item && item.id != null ? item.id : `unknown-${idx}`
        );
        if (seenAnnouncements[key]) return false;
        seenAnnouncements[key] = true;
        return true;
      });
      const announcements = dedupedAnnouncements
        .map(normalizeAnnouncement)
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned))
        .slice(0, 5);

      const specimenSource = toArray(res.hot_specimens).length
        ? toArray(res.hot_specimens)
        : toArray(res.popular_specimens).length
          ? toArray(res.popular_specimens)
          : toArray(res.specimens);
      const hotSpecimens = specimenSource.map(normalizeSpecimen).slice(0, 6);

      const activitySource = toArray(res.upcoming_activities).length
        ? toArray(res.upcoming_activities)
        : toArray(res.activities);
      const activities = activitySource.map(normalizeActivity).slice(0, 4);

      this.setData({
        loading: false,
        initialized: true,
        error: false,
        museumName,
        museumSubtitle,
        banners,
        announcements,
        hotSpecimens,
        activities,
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
    this.loadHome();
  },

  onBannerTap(e: any) {
    const index = Number(e.currentTarget.dataset.index);
    const banner = this.data.banners[index];
    if (!banner) return;
    const id = banner.target_id;
    if (id === null || id === undefined || id === '') return;

    let url = '';
    switch (banner.target_type) {
      case 'specimen':
        url = `/pages/specimen/detail/index?id=${id}`;
        break;
      case 'activity':
        url = `/pages/activity/detail/index?id=${id}`;
        break;
      case 'science_article':
        url = `/pages/article/detail/index?id=${id}`;
        break;
      case 'announcement':
        url = `/pages/announcement/detail/index?id=${id}`;
        break;
      default:
        break;
    }
    if (url) {
      wx.navigateTo({ url });
    }
  },

  onQuickAction(e: any) {
    const key = e.currentTarget.dataset.key;
    if (key === 'booking') {
      wx.navigateTo({ url: '/pages/visit/booking/index' });
    } else if (key === 'borrow') {
      appStore.setPendingSpecimenFilter({ borrowable: true });
      wx.switchTab({ url: '/pages/specimen/list/index' });
    } else if (key === 'articles') {
      wx.navigateTo({ url: '/pages/article/list/index' });
    } else if (key === 'announcements') {
      wx.navigateTo({ url: '/pages/announcement/list/index' });
    }
  },

  goAnnouncementList() {
    wx.navigateTo({ url: '/pages/announcement/list/index' });
  },

  goSpecimenList() {
    wx.switchTab({ url: '/pages/specimen/list/index' });
  },

  goScience() {
    wx.switchTab({ url: '/pages/science/index' });
  },

  onAnnouncementTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id === null || id === undefined || id === '') return;
    wx.navigateTo({ url: `/pages/announcement/detail/index?id=${id}` });
  },

  onSpecimenTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id === null || id === undefined || id === '') return;
    wx.navigateTo({ url: `/pages/specimen/detail/index?id=${id}` });
  },

  onActivityTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id === null || id === undefined || id === '') return;
    wx.navigateTo({ url: `/pages/activity/detail/index?id=${id}` });
  },
});
