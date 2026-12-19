import { articleApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import { formatDateTime, resolveMediaUrl } from '../../../utils/format';

interface ArticleDetail {
  id: number;
  title: string;
  summary: string;
  content: string;
  cover: string;
  author: string;
  categoryName: string;
  publishedAt: string;
  viewCount: number;
  favoriteCount: number;
  isFavorited: boolean;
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

function normalizeDetail(raw: any): ArticleDetail {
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
    summary: data.summary || data.excerpt || '',
    content: data.content || '',
    cover: resolveMediaUrl(data.cover_url || data.cover_image || data.cover),
    author: data.author || data.author_name || '佚名',
    categoryName: String(category || ''),
    publishedAt: formatDateTime(data.published_at),
    viewCount: Number(data.view_count) || 0,
    favoriteCount: Number(data.favorite_count || data.favoriteCount) || 0,
    isFavorited: Boolean(data.is_favorited || data.favorited),
  };
}

Page({
  data: {
    articleId: 0,
    article: null as ArticleDetail | null,
    loading: true,
    error: '',
    favoriteLoading: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = Number(options && options.id);
    if (!Number.isFinite(id) || id <= 0) {
      this.setData({ loading: false, error: '文章参数无效' });
      return;
    }
    this.setData({ articleId: id });
    this.loadDetail();
  },

  onPullDownRefresh() {
    if (this.data.articleId > 0) {
      this.loadDetail();
    } else {
      wx.stopPullDownRefresh();
    }
  },

  async loadDetail() {
    const id = this.data.articleId;
    if (!id) {
      return;
    }
    this.setData({ loading: true, error: '' });
    try {
      const res = await articleApi.getDetail(id);
      const article = normalizeDetail(res);
      this.setData({ article, loading: false, error: '' });
      wx.setNavigationBarTitle({ title: '科普文章详情' });
    } catch (err) {
      this.setData({
        loading: false,
        error: getErrorMessage(err, '文章加载失败，请稍后重试'),
      });
    } finally {
      wx.stopPullDownRefresh();
    }
  },

  onRetry() {
    if (this.data.articleId > 0) {
      this.loadDetail();
    }
  },

  async onToggleFavorite() {
    const article = this.data.article;
    if (!article || this.data.favoriteLoading) {
      return;
    }

    const targetId = article.id || this.data.articleId;
    const redirectUrl = `/pages/article/detail/index?id=${targetId}`;
    if (!authStore.requireLogin(redirectUrl)) {
      return;
    }

    const nextFavorited = !article.isFavorited;
    this.setData({ favoriteLoading: true });

    try {
      if (nextFavorited) {
        await articleApi.favorite(targetId);
      } else {
        await articleApi.unfavorite(targetId);
      }
      const favoriteCount = Math.max(0, article.favoriteCount + (nextFavorited ? 1 : -1));
      this.setData({
        article: Object.assign({}, article, {
          isFavorited: nextFavorited,
          favoriteCount,
        }),
        favoriteLoading: false,
      });
      wx.showToast({
        title: nextFavorited ? '已收藏' : '已取消收藏',
        icon: 'success',
      });
    } catch (err) {
      this.setData({ favoriteLoading: false });
      wx.showToast({
        title: getErrorMessage(
          err,
          nextFavorited ? '收藏失败，请稍后重试' : '取消收藏失败，请稍后重试'
        ),
        icon: 'none',
      });
    }
  },
});
