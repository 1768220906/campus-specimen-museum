import { specimenApi } from '../../../services/api';
import { appStore } from '../../../store/app';
import { resolveMediaUrl } from '../../../utils/format';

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

function normalizeCategory(item: any, index: number) {
  const id = item.id != null ? item.id : item.category_id != null ? item.category_id : index + 1;
  return {
    id,
    name: item.name || item.title || '未分类',
  };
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

Page({
  data: {
    categories: [] as any[],
    activeCategoryId: 0,
    keyword: '',
    borrowableOnly: false,
    list: [] as any[],
    page: 1,
    pageSize: 10,
    total: 0,
    hasMore: true,
    loading: false,
    loadingMore: false,
    initialized: false,
    error: false,
    requestSeq: 0,
  },

  onLoad() {
    this.loadCategories();
  },

  onShow() {
    const pending = appStore.consumePendingSpecimenFilter();
    if (pending) {
      const activeCategoryId = pending.categoryId != null ? Number(pending.categoryId) : 0;
      const keyword = pending.keyword || '';
      const borrowableOnly = pending.borrowable != null ? Boolean(pending.borrowable) : false;
      this.setData(
        {
          activeCategoryId: Number.isNaN(activeCategoryId) ? 0 : activeCategoryId,
          keyword,
          borrowableOnly,
        },
        () => {
          this.reload();
        }
      );
    } else if (!this.data.initialized) {
      this.reload();
    }
  },

  onPullDownRefresh() {
    this.loadCategories();
    this.reload().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading && !this.data.loadingMore) {
      this.fetchList(false);
    }
  },

  async loadCategories() {
    try {
      const res: any = await specimenApi.getCategories();
      const raw = extractArray(res);
      const categories = raw
        .map(normalizeCategory)
        .filter((item) => item.id !== null && item.id !== undefined);
      this.setData({ categories });
    } catch (e) {
      // keep "全部" tab available even if categories fail to load
    }
  },

  reload() {
    return this.fetchList(true);
  },

  async fetchList(reset: boolean) {
    if (!reset && (this.data.loading || this.data.loadingMore || !this.data.hasMore)) {
      return;
    }
    const seq = this.data.requestSeq + 1;
    const page = reset ? 1 : this.data.page + 1;
    const pageSize = this.data.pageSize;

    if (reset) {
      this.setData({
        requestSeq: seq,
        loading: true,
        loadingMore: false,
        error: false,
      });
    } else {
      this.setData({
        requestSeq: seq,
        loadingMore: true,
      });
    }

    try {
      const params: Record<string, any> = { page, page_size: pageSize };
      if (this.data.activeCategoryId) {
        params.category_id = this.data.activeCategoryId;
      }
      if (this.data.borrowableOnly) {
        params.borrowable = 1;
      }
      const keyword = this.data.keyword.trim();
      const res: any = keyword
        ? await specimenApi.search({ ...params, keyword })
        : await specimenApi.getList(params);

      if (seq !== this.data.requestSeq) return;

      const raw = extractArray(res);
      const items = raw.map(normalizeSpecimen);
      const meta = (res && (res.pagination || res.meta)) || res || {};
      const total = Number(
        meta.total != null ? meta.total : res && res.total != null ? res.total : raw.length
      );
      const totalPages = Number(
        meta.total_pages != null
          ? meta.total_pages
          : meta.last_page != null
            ? meta.last_page
            : NaN
      );

      let hasMore: boolean;
      if (typeof meta.has_more === 'boolean') {
        hasMore = meta.has_more;
      } else if (typeof meta.hasMore === 'boolean') {
        hasMore = meta.hasMore;
      } else if (!Number.isNaN(totalPages)) {
        hasMore = page < totalPages;
      } else if (total > 0) {
        hasMore = page * pageSize < total;
      } else {
        hasMore = raw.length >= pageSize;
      }
      if (!raw.length) hasMore = false;

      this.setData({
        list: reset ? items : [...this.data.list, ...items],
        page,
        total: Number.isNaN(total) ? items.length : total,
        hasMore,
        loading: false,
        loadingMore: false,
        initialized: true,
        error: false,
      });
    } catch (e) {
      if (seq !== this.data.requestSeq) return;
      if (reset) {
        this.setData({
          loading: false,
          loadingMore: false,
          initialized: true,
          error: true,
          list: [],
        });
      } else {
        this.setData({ loadingMore: false });
        wx.showToast({ title: '加载失败，请重试', icon: 'none' });
      }
    }
  },

  onKeywordInput(e: any) {
    this.setData({ keyword: e.detail.value || '' });
  },

  onSearchConfirm() {
    this.reload();
  },

  onClearKeyword() {
    if (!this.data.keyword) return;
    this.setData({ keyword: '' }, () => {
      this.reload();
    });
  },

  onCategoryTap(e: any) {
    const rawId = e.currentTarget.dataset.id;
    const id = Number(rawId);
    const activeCategoryId = Number.isNaN(id) ? 0 : id;
    if (activeCategoryId === this.data.activeCategoryId) return;
    this.setData({ activeCategoryId }, () => {
      this.reload();
    });
  },

  onBorrowableChange(e: any) {
    const borrowableOnly = Boolean(e.detail.value);
    if (borrowableOnly === this.data.borrowableOnly) return;
    this.setData({ borrowableOnly }, () => {
      this.reload();
    });
  },

  onRetry() {
    this.reload();
  },

  onResetFilters() {
    this.setData(
      {
        activeCategoryId: 0,
        keyword: '',
        borrowableOnly: false,
      },
      () => {
        this.reload();
      }
    );
  },

  onSpecimenTap(e: any) {
    const id = e.currentTarget.dataset.id;
    if (id === null || id === undefined || id === '') return;
    wx.navigateTo({ url: `/pages/specimen/detail/index?id=${id}` });
  },
});
