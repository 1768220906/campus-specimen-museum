import { articleApi, specimenApi } from '../../services/api';
import { authStore } from '../../store/auth';
import { formatDateTime, resolveMediaUrl } from '../../utils/format';

type TabKey = 'specimen' | 'article' | 'history';
type TargetType = 'specimen' | 'article';

interface TabItem {
  key: TabKey;
  label: string;
}

interface CollectionItem {
  key: string;
  targetId: number;
  targetType: TargetType;
  title: string;
  subtitle: string;
  coverUrl: string;
  typeLabel: string;
  typeGlyph: string;
  timeText: string;
  available: boolean;
}

interface EmptyState {
  title: string;
  desc: string;
  actionLabel: string;
  actionUrl: string;
  glyph: string;
}

interface TapDatasetEvent {
  currentTarget: {
    dataset: Record<string, any>;
  };
}

const TAB_KEYS: TabKey[] = ['specimen', 'article', 'history'];

const TABS: TabItem[] = [
  { key: 'specimen', label: '标本收藏' },
  { key: 'article', label: '文章收藏' },
  { key: 'history', label: '最近浏览' },
];

const EMPTY_STATES: Record<TabKey, EmptyState> = {
  specimen: {
    title: '还没有收藏标本',
    desc: '在标本详情页点击收藏，就能在这里快速找到它。',
    actionLabel: '去逛标本',
    actionUrl: '/pages/specimen/list/index',
    glyph: '藏',
  },
  article: {
    title: '还没有收藏文章',
    desc: '遇到感兴趣的科普文章，记得收藏起来慢慢阅读。',
    actionLabel: '阅读科普文章',
    actionUrl: '/pages/article/list/index',
    glyph: '文',
  },
  history: {
    title: '暂无浏览足迹',
    desc: '浏览过的标本与科普文章会记录在这里。',
    actionLabel: '去逛标本',
    actionUrl: '/pages/specimen/list/index',
    glyph: '迹',
  },
};

let requestSeq = 0;

function hasOwn(source: any, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(source, key);
}

function isUnavailable(raw: any): boolean {
  if (!raw || typeof raw !== 'object') return true;

  const nestedKeys = ['target', 'specimen', 'article', 'item'];
  for (let i = 0; i < nestedKeys.length; i += 1) {
    const nestedKey = nestedKeys[i];
    if (hasOwn(raw, nestedKey) && raw[nestedKey] === null) {
      return true;
    }
  }

  const sources: any[] = [raw];
  for (let i = 0; i < nestedKeys.length; i += 1) {
    const nested = raw[nestedKeys[i]];
    if (nested && typeof nested === 'object') {
      sources.push(nested);
    }
  }

  const badStatuses = [
    'unpublished',
    'offline',
    'disabled',
    'deleted',
    'removed',
    'archived',
    'inactive',
    'unavailable',
    'hidden',
    'draft',
  ];

  for (let i = 0; i < sources.length; i += 1) {
    const source = sources[i];
    if (source.is_available === false || source.available === false) return true;
    if (source.is_published === false || source.published === false) return true;
    if (source.deleted_at) return true;

    const statuses = [source.status, source.publish_status, source.target_status, source.display_status, source.availability];
    for (let j = 0; j < statuses.length; j += 1) {
      const status = statuses[j];
      if (typeof status === 'string' && badStatuses.indexOf(status.toLowerCase()) >= 0) {
        return true;
      }
    }
  }

  return false;
}

function normalizeItem(raw: any, tab: TabKey, index: number): CollectionItem {
  const record = raw && typeof raw === 'object' ? raw : {};
  let target: any = record;
  if (record.target && typeof record.target === 'object') {
    target = record.target;
  } else if (record.specimen && typeof record.specimen === 'object') {
    target = record.specimen;
  } else if (record.article && typeof record.article === 'object') {
    target = record.article;
  } else if (record.item && typeof record.item === 'object') {
    target = record.item;
  }

  let targetType: TargetType = 'specimen';
  if (tab === 'article') {
    targetType = 'article';
  } else if (tab === 'history') {
    const rawType = String(
      record.target_type || record.targetType || record.type || record.resource_type || target.target_type || target.type || '',
    ).toLowerCase();
    if (rawType.indexOf('article') >= 0) {
      targetType = 'article';
    }
  }

  const rawId =
    target.id !== undefined && target.id !== null
      ? target.id
      : record.target_id !== undefined && record.target_id !== null
        ? record.target_id
        : record.targetId !== undefined && record.targetId !== null
          ? record.targetId
          : record.specimen_id !== undefined && record.specimen_id !== null
            ? record.specimen_id
            : record.article_id !== undefined && record.article_id !== null
              ? record.article_id
              : record.resource_id !== undefined && record.resource_id !== null
                ? record.resource_id
                : record.id;
  const targetId = Number(rawId) || 0;

  let title = String(
    target.name ||
      target.title ||
      record.target_name ||
      record.target_title ||
      record.title ||
      record.name ||
      (targetType === 'article' ? '未命名文章' : '未命名标本'),
  ).trim();

  let category = '';
  const rawCategory = target.category_name || record.category_name || target.category || record.category;
  if (typeof rawCategory === 'string') {
    category = rawCategory;
  } else if (rawCategory && typeof rawCategory === 'object') {
    category = rawCategory.name || '';
  }

  const latinName = target.latin_name || target.scientific_name || target.latinName || '';
  const summary =
    target.summary ||
    target.excerpt ||
    target.description ||
    target.intro ||
    record.target_summary ||
    record.target_description ||
    record.summary ||
    '';
  let subtitle = '';
  if (targetType === 'specimen') {
    subtitle = String(latinName || category || summary || '').trim();
  } else {
    subtitle = String(summary || category || target.author || target.author_name || '').trim();
  }

  const coverRaw =
    target.cover_url ||
    target.cover_image ||
    target.image_url ||
    target.image ||
    target.thumbnail ||
    target.thumb ||
    target.cover ||
    record.target_cover ||
    record.target_cover_url ||
    record.target_image ||
    record.cover_url ||
    record.cover_image ||
    record.image_url ||
    record.cover ||
    '';
  const coverUrl = resolveMediaUrl(typeof coverRaw === 'string' ? coverRaw : '');

  const rawTime =
    record.favorited_at ||
    record.favorite_at ||
    record.browsed_at ||
    record.visited_at ||
    record.viewed_at ||
    record.created_at ||
    record.updated_at ||
    target.favorited_at ||
    target.created_at ||
    '';
  const prefix = tab === 'history' ? '浏览于' : '收藏于';
  const timeText = rawTime ? `${prefix} ${formatDateTime(rawTime)}` : tab === 'history' ? '最近浏览' : '已收藏';

  const typeLabel = targetType === 'article' ? '科普文章' : '馆藏标本';
  const typeGlyph = targetType === 'article' ? '文' : '标';
  if (!title) {
    title = targetType === 'article' ? '未命名文章' : '未命名标本';
  }

  const keyBase = targetId || index;
  return {
    key: `${tab}-${targetType}-${keyBase}-${index}`,
    targetId,
    targetType,
    title,
    subtitle,
    coverUrl,
    typeLabel,
    typeGlyph,
    timeText,
    available: !isUnavailable(record),
  };
}

function extractList(res: any): any[] {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  if (Array.isArray(res.list)) return res.list;
  if (Array.isArray(res.data)) return res.data;
  if (res.data && Array.isArray(res.data.items)) return res.data.items;
  if (res.data && Array.isArray(res.data.list)) return res.data.list;
  return [];
}

Page({
  data: {
    loggedIn: true,
    loading: false,
    clearing: false,
    removingKey: '',
    activeTab: 'specimen' as TabKey,
    tabs: TABS,
    items: [] as CollectionItem[],
    emptyTitle: EMPTY_STATES.specimen.title,
    emptyDesc: EMPTY_STATES.specimen.desc,
    emptyActionLabel: EMPTY_STATES.specimen.actionLabel,
    emptyActionUrl: EMPTY_STATES.specimen.actionUrl,
    emptyGlyph: EMPTY_STATES.specimen.glyph,
  },

  onLoad(options: Record<string, string | undefined>) {
    const rawTab = (options && options.tab) as string | undefined;
    const activeTab: TabKey =
      rawTab === 'article' || rawTab === 'history' || rawTab === 'specimen' ? rawTab : 'specimen';
    this.setData({
      activeTab,
      ...this.emptyStateFor(activeTab),
    });

    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false });
      authStore.requireLogin(`/pages/collection/index?tab=${activeTab}`);
      return;
    }
    this.setData({ loggedIn: true });
  },

  onShow() {
    if (!authStore.isLoggedIn()) {
      this.setData({ loggedIn: false, loading: false });
      return;
    }
    this.setData({ loggedIn: true });
    this.loadTab(this.data.activeTab);
  },

  emptyStateFor(tab: TabKey) {
    const state = EMPTY_STATES[tab];
    return {
      emptyTitle: state.title,
      emptyDesc: state.desc,
      emptyActionLabel: state.actionLabel,
      emptyActionUrl: state.actionUrl,
      emptyGlyph: state.glyph,
    };
  },

  async loadTab(tab: TabKey) {
    if (!authStore.isLoggedIn()) return;
    const requestId = (requestSeq += 1);
    this.setData({ loading: true });
    try {
      let res: any;
      if (tab === 'specimen') {
        res = await specimenApi.getMyFavorites('specimen');
      } else if (tab === 'article') {
        res = await specimenApi.getMyFavorites('article');
      } else {
        res = await specimenApi.getBrowseHistory();
      }
      if (requestId !== requestSeq || this.data.activeTab !== tab) return;
      const items = extractList(res).map((raw, index) => normalizeItem(raw, tab, index));
      this.setData({ items, loading: false });
    } catch {
      if (requestId !== requestSeq || this.data.activeTab !== tab) return;
      this.setData({ items: [], loading: false });
    }
  },

  onTabTap(e: TapDatasetEvent) {
    const nextTab = e.currentTarget.dataset.tab as TabKey;
    if (!nextTab || nextTab === this.data.activeTab) return;
    if (TAB_KEYS.indexOf(nextTab) < 0) return;
    this.setData({
      activeTab: nextTab,
      items: [],
      loading: true,
      ...this.emptyStateFor(nextTab),
    });
    this.loadTab(nextTab);
  },

  onItemTap(e: TapDatasetEvent) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.items[index];
    if (!item || !item.available || !item.targetId) return;
    const baseUrl = item.targetType === 'article' ? '/pages/article/detail/index' : '/pages/specimen/detail/index';
    wx.navigateTo({ url: `${baseUrl}?id=${item.targetId}` });
  },

  async onUnfavoriteTap(e: TapDatasetEvent) {
    const targetId = Number(e.currentTarget.dataset.id);
    const rawType = String(e.currentTarget.dataset.type || 'specimen');
    const targetType: TargetType = rawType === 'article' ? 'article' : 'specimen';
    if (!targetId || this.data.removingKey) return;

    const removingKey = `${targetType}-${targetId}`;
    this.setData({ removingKey });
    try {
      if (targetType === 'article') {
        await articleApi.unfavorite(targetId);
      } else {
        await specimenApi.unfavorite(targetId);
      }
      const items = this.data.items.filter(
        (item) => !(item.targetType === targetType && item.targetId === targetId),
      );
      this.setData({ items });
      wx.showToast({ title: '已取消收藏', icon: 'none' });
    } catch {
      // 请求层已统一提示错误
    } finally {
      this.setData({ removingKey: '' });
    }
  },

  onClearHistoryTap() {
    if (this.data.clearing || this.data.items.length === 0) return;
    wx.showModal({
      title: '清空浏览足迹',
      content: '清空后将无法恢复，确认清空全部最近浏览记录吗？',
      confirmText: '清空',
      confirmColor: '#BA1A1A',
      success: (res) => {
        if (!res.confirm) return;
        this.clearBrowseHistory();
      },
    });
  },

  async clearBrowseHistory() {
    if (this.data.clearing) return;
    this.setData({ clearing: true });
    try {
      await specimenApi.clearBrowseHistory();
      requestSeq += 1;
      this.setData({ items: [] });
      wx.showToast({ title: '已清空浏览足迹', icon: 'none' });
    } catch {
      // 请求层已统一提示错误
    } finally {
      this.setData({ clearing: false });
    }
  },

  onEmptyActionTap() {
    const url = this.data.emptyActionUrl;
    if (!url) return;
    wx.navigateTo({ url });
  },

  onLoginTap() {
    const tab = this.data.activeTab || 'specimen';
    authStore.requireLogin(`/pages/collection/index?tab=${tab}`);
  },
});
