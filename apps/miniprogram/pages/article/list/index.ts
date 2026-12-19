import { articleApi } from '../../../services/api';
import { formatDate, resolveMediaUrl } from '../../../utils/format';

interface CategoryOption {
  id: number;
  name: string;
}

interface ArticleCard {
  id: number;
  title: string;
  summary: string;
  cover: string;
  author: string;
  categoryName: string;
  viewCount: number;
  publishedAt: string;
}

const PAGE_SIZE = 10;

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  }
  return fallback;
}

function normalizeArticle(raw: any): ArticleCard {
  const data = raw || {};
  const category =
    data.category_name ||
    (data.category && typeof data.category === 'object'
      ? data.category.name || data.category.label
      : '') ||
    (typeof data.category === 'string' ? data.category : '');

  return {
    id: Number(data.id) || 0,
    title: data.title || '未命名文章',
    summary: data.summary || data.excerpt || '暂无摘要',
    cover: resolveMediaUrl(data.cover_url || data.cover_image || data.cover),
    author: data.author || data.author_name || '佚名',
    categoryName: String(category || ''),
    viewCount: Number(data.view_count) || 0,
    publishedAt: formatDate(data.published_at),
  };
}

Page({
  data: {
    categories: [{ id: 0, name: '全部' }] as CategoryOption[],
    activeCategoryId: 0,
    keyword: '',
    articles: [] as ArticleCard[],
    page: 1,
    total: 0,
    hasMore: true,
    loading: true,
    loadingMore: false,
    error: '',
    reqSeq: 0,
  },

  onLoad() {
    this.loadCategories();
    this.loadArticles(true, false);
  },

  onPullDownRefresh() {
    this.loadCategories();
    this.loadArticles(true, true);
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      this.loadArticles(false, false);
    }
  },

  async loadCategories() {
    try {
      const res = await articleApi.getCategories();
      const data = res as any;
      const rawItems: any[] = data && Array.isArray(data.items) ? data.items : [];
      const categories: CategoryOption[] = [{ id: 0, name: '全部' }];

      rawItems.forEach((item: any) => {
        const id = Number(item && item.id);
        const name = item && (item.name || item.title || item.label);
        if (Number.isFinite(id) && id > 0 && name) {
          categories.push({ id, name: String(name) });
        }
      });

      this.setData({ categories });
    } catch {
      // Keep the default "全部" option when category loading fails.
    }
  },

  async loadArticles(reset: boolean, keepList: boolean) {
    if (!reset && (this.data.loading || this.data.loadingMore || !this.data.hasMore)) {
      return;
    }

    const page = reset ? 1 : this.data.page + 1;
    const seq = reset ? this.data.reqSeq + 1 : this.data.reqSeq;

    if (reset) {
      this.setData({
        reqSeq: seq,
        loading: !keepList || this.data.articles.length === 0,
        error: '',
        page: 1,
        hasMore: true,
        loadingMore: false,
        articles: keepList ? this.data.articles : [],
      });
    } else {
      this.setData({ loadingMore: true });
    }

    const params: Record<string, any> = { page, page_size: PAGE_SIZE };
    if (this.data.activeCategoryId > 0) {
      params.category_id = this.data.activeCategoryId;
    }
    const keyword = this.data.keyword.trim();
    if (keyword) {
      params.keyword = keyword;
    }

    try {
      const res = await articleApi.getList(params);
      if (seq !== this.data.reqSeq) {
        return;
      }

      const data = res as any;
      const rawItems: any[] = data && Array.isArray(data.items)
        ? data.items
        : data && Array.isArray(data.list)
          ? data.list
          : [];
      const cards = rawItems.map((item: any) => normalizeArticle(item));
      const accumulated = (reset ? 0 : this.data.articles.length) + cards.length;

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
        articles: reset ? cards : this.data.articles.concat(cards),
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
      } else if (keepList && this.data.articles.length > 0) {
        this.setData({ loading: false, loadingMore: false });
        wx.showToast({ title: getErrorMessage(err, '刷新失败，请稍后重试'), icon: 'none' });
      } else {
        this.setData({
          loading: false,
          loadingMore: false,
          error: getErrorMessage(err, '文章加载失败，请稍后重试'),
        });
      }
    } finally {
      if (reset) {
        wx.stopPullDownRefresh();
      }
    }
  },

  onKeywordInput(e: any) {
    this.setData({ keyword: (e && e.detail && e.detail.value) || '' });
  },

  onSearch() {
    this.loadArticles(true, false);
  },

  onClearKeyword() {
    this.setData({ keyword: '' });
    this.loadArticles(true, false);
  },

  onSelectCategory(e: any) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : 0) || 0;
    if (id === this.data.activeCategoryId) {
      return;
    }
    this.setData({ activeCategoryId: id });
    this.loadArticles(true, false);
  },

  onRetry() {
    this.loadCategories();
    this.loadArticles(true, false);
  },

  onTapArticle(e: any) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : 0);
    if (!Number.isFinite(id) || id <= 0) {
      return;
    }
    wx.navigateTo({ url: `/pages/article/detail/index?id=${id}` });
  },
});
