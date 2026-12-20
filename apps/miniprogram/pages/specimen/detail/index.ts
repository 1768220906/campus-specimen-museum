import { specimenApi } from '../../../services/api';
import { authStore } from '../../../store/auth';
import { resolveMediaUrl, formatDate } from '../../../utils/format';

function pickString(...values: any[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function pickImageUrl(image: any): string {
  if (!image) return '';
  if (typeof image === 'string') return resolveMediaUrl(image);
  if (typeof image === 'object') {
    return resolveMediaUrl(
      image.image_url || image.url || image.path || image.file_url || image.src || ''
    );
  }
  return '';
}

Page({
  data: {
    id: 0,
    loading: true,
    initialized: false,
    error: false,
    specimen: null as any,
    images: [] as string[],
    currentImage: 0,
    metaList: [] as any[],
    isFavorited: false,
    favoriteLoading: false,
  },

  onLoad(options: Record<string, string | undefined>) {
    const rawId = options && options.id ? String(options.id) : '';
    const id = Number(rawId);
    if (!rawId || !Number.isFinite(id) || id <= 0) {
      this.setData({
        loading: false,
        initialized: true,
        error: true,
        specimen: null,
      });
      return;
    }
    this.setData({ id });
    this.loadDetail();
  },

  async loadDetail() {
    if (!this.data.id) return;
    this.setData({ loading: true, error: false });
    try {
      const res: any = await specimenApi.getDetail(this.data.id);
      const raw = res && res.specimen && typeof res.specimen === 'object' ? res.specimen : res || {};

      const imagesSource = Array.isArray(raw.images)
        ? raw.images
        : Array.isArray(raw.image_list)
          ? raw.image_list
          : Array.isArray(raw.gallery)
            ? raw.gallery
            : [];
      let images: string[] = imagesSource
        .map(pickImageUrl)
        .filter((url: string) => Boolean(url));
      if (!images.length) {
        const cover = pickImageUrl(
          raw.cover_url ||
            raw.cover_image_url ||
            raw.cover_image ||
            raw.cover ||
            raw.image_url ||
            raw.cover_image_path ||
            ''
        );
        if (cover) images = [cover];
      }

      const availableQuantity = Number(
        raw.available_quantity != null
          ? raw.available_quantity
          : raw.available_qty != null
            ? raw.available_qty
            : raw.stock != null
              ? raw.stock
              : 0
      );
      const totalQuantityRaw =
        raw.total_quantity != null
          ? raw.total_quantity
          : raw.quantity != null
            ? raw.quantity
            : raw.total_count != null
              ? raw.total_count
              : null;
      const totalQuantity = totalQuantityRaw != null ? Number(totalQuantityRaw) : availableQuantity;
      const allowBorrow =
        raw.allow_borrow != null
          ? Boolean(raw.allow_borrow)
          : raw.borrowable != null
            ? Boolean(raw.borrowable)
            : true;
      const canBorrow = allowBorrow && availableQuantity > 0;

      const categoryRaw = raw.category;
      const categoryName =
        pickString(
          raw.category_name,
          raw.category_label,
          typeof categoryRaw === 'string' ? categoryRaw : categoryRaw && categoryRaw.name
        ) || '未分类';

      const location =
        pickString(
          raw.location,
          raw.collection_location,
          raw.collect_location,
          raw.habitat,
          raw.origin
        ) || '-';
      const collectionRaw = pickString(
        raw.collection_date,
        raw.collected_at,
        raw.collect_date,
        raw.collection_time
      );
      const collectionDate = collectionRaw ? formatDate(collectionRaw) : '-';
      const collector =
        pickString(raw.collector, raw.collector_name, raw.collected_by, raw.collectors) || '-';
      const preservation =
        pickString(
          raw.preservation_method,
          raw.preservation,
          raw.preservation_type,
          raw.preservation_way
        ) || '-';
      const storage =
        pickString(raw.storage_location, raw.storage, raw.storage_place, raw.storage_area) || '-';

      const morphology = pickString(
        raw.morphology,
        raw.morphology_description,
        raw.morphology_desc,
        raw.shape_description,
        raw.description
      );
      const scienceValue = pickString(
        raw.science_value,
        raw.science_value_description,
        raw.scientific_value,
        raw.science_desc,
        raw.academic_value
      );
      const popularIntro = pickString(
        raw.popular_intro,
        raw.popular_science,
        raw.popular_description,
        raw.popular_intro_text,
        raw.intro
      );

      const isFavorited = Boolean(
        raw.is_favorited != null
          ? raw.is_favorited
          : raw.is_favorite != null
            ? raw.is_favorite
            : raw.favorited
      );

      const specimen = {
        id: raw.id != null ? raw.id : this.data.id,
        name: pickString(raw.name, raw.common_name, raw.title) || '未命名标本',
        scientificName: pickString(raw.scientific_name, raw.latin_name, raw.latin),
        code: pickString(raw.code, raw.specimen_code, raw.catalog_no) || '-',
        categoryName,
        availableQuantity,
        totalQuantity,
        allowBorrow,
        canBorrow,
        morphology: morphology || '暂无形态特征记录',
        scienceValue: scienceValue || '暂无科学价值说明',
        popularIntro: popularIntro || '暂无科普介绍',
      };

      const metaList = [
        { label: '采集地点', value: location },
        { label: '采集日期', value: collectionDate },
        { label: '采集人', value: collector },
        { label: '保存方式', value: preservation },
        { label: '存放位置', value: storage },
      ];

      this.setData({
        loading: false,
        initialized: true,
        error: false,
        specimen,
        images,
        currentImage: 0,
        metaList,
        isFavorited,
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
    this.loadDetail();
  },

  onSwiperChange(e: any) {
    const current = Number(e.detail && e.detail.current != null ? e.detail.current : 0);
    this.setData({ currentImage: current });
  },

  onPreviewImage(e: any) {
    const index = Number(e.currentTarget.dataset.index || 0);
    const urls = this.data.images;
    if (!urls.length) return;
    wx.previewImage({
      current: urls[index] || urls[0],
      urls,
    });
  },

  async onToggleFavorite() {
    if (this.data.favoriteLoading || !this.data.specimen) return;
    const id = Number(this.data.specimen.id != null ? this.data.specimen.id : this.data.id);
    if (!id) return;
    const redirectUrl = `/pages/specimen/detail/index?id=${id}`;
    if (!authStore.requireLogin(redirectUrl)) return;

    const nextState = !this.data.isFavorited;
    this.setData({ favoriteLoading: true });
    try {
      const res: any = nextState
        ? await specimenApi.favorite(id)
        : await specimenApi.unfavorite(id);
      let isFavorited = nextState;
      if (res && typeof res === 'object') {
        if (typeof res.is_favorited === 'boolean') {
          isFavorited = res.is_favorited;
        } else if (typeof res.favorited === 'boolean') {
          isFavorited = res.favorited;
        } else if (typeof res.is_favorite === 'boolean') {
          isFavorited = res.is_favorite;
        }
      }
      this.setData({ isFavorited, favoriteLoading: false });
      wx.showToast({
        title: isFavorited ? '已收藏' : '已取消收藏',
        icon: 'none',
      });
    } catch (e) {
      this.setData({ favoriteLoading: false });
    }
  },

  onApplyBorrow() {
    const specimen = this.data.specimen;
    if (!specimen || !specimen.canBorrow) return;
    const id = specimen.id != null ? specimen.id : this.data.id;
    const url = `/pages/borrowing/apply/index?specimenId=${id}`;
    if (!authStore.requireLogin(url)) return;
    wx.navigateTo({ url });
  },
});
