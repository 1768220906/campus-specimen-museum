import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  EyeOff,
  Image as ImageIcon,
  ImagePlus,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type AnnouncementCategory,
  type AnnouncementItem,
  type AnnouncementStatus,
  type BannerItem,
  type BannerTargetType,
  type CreateAnnouncementPayload,
  type CreateBannerPayload,
  type UpdateAnnouncementPayload,
  type UpdateBannerPayload,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import { formatDateTime, formatNumber, resolveMediaUrl } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';

const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  open_notice: '开馆公告',
  visit_notice: '参观公告',
  activity_notice: '活动公告',
  closure_notice: '闭馆公告',
  other_notice: '其他公告',
};

const ANNOUNCEMENT_STATUS_META: Record<
  AnnouncementStatus,
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: '草稿', variant: 'warning' },
  published: { label: '已发布', variant: 'success' },
  withdrawn: { label: '已撤回', variant: 'neutral' },
};

const BANNER_TARGET_LABELS: Record<BannerTargetType, string> = {
  none: '无跳转',
  announcement: '公告通知',
  activity: '科普活动',
  article: '科普文章',
  specimen: '馆藏标本',
};

const BANNER_TARGET_TYPES: BannerTargetType[] = [
  'none',
  'announcement',
  'activity',
  'article',
  'specimen',
];

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

type AnnouncementStatusFilter = 'all' | AnnouncementStatus;
type AnnouncementCategoryFilter = 'all' | AnnouncementCategory;
type PublishableAnnouncementStatus = 'draft' | 'published';

interface AnnouncementFormState {
  title: string;
  category: AnnouncementCategory;
  content: string;
  publisher: string;
  is_pinned: boolean;
  status: PublishableAnnouncementStatus;
}

const EMPTY_ANNOUNCEMENT_FORM: AnnouncementFormState = {
  title: '',
  category: 'open_notice',
  content: '',
  publisher: '',
  is_pinned: false,
  status: 'draft',
};

interface BannerFormState {
  title: string;
  image_path: string;
  target_type: BannerTargetType;
  target_id: string;
  sort_order: string;
}

const EMPTY_BANNER_FORM: BannerFormState = {
  title: '',
  image_path: '',
  target_type: 'none',
  target_id: '',
  sort_order: '0',
};

function mapApiFieldErrors(error: unknown): Record<string, string> {
  const raw = getApiFieldErrors(error);
  const mapped: Record<string, string> = {};
  Object.entries(raw).forEach(([key, messages]) => {
    if (messages && messages[0]) {
      mapped[key] = messages[0];
    }
  });
  return mapped;
}

function sortBannerItems(items: BannerItem[]): BannerItem[] {
  return [...items].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
}

async function fetchAllBannerItems(): Promise<BannerItem[]> {
  const pageSize = 100;
  const collected: BannerItem[] = [];
  let page = 1;
  for (let guard = 0; guard < 100; guard += 1) {
    const result = await adminApi.banners.list({ page, page_size: pageSize });
    collected.push(...result.items);
    if (!result.pagination.has_more || result.items.length === 0) {
      break;
    }
    page += 1;
  }
  return collected;
}

type AggregateTab = 'announcements' | 'banners';

export function AnnouncementsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const canViewAnnouncements = hasPermission('announcement.view');
  const canViewBanners = hasPermission('banner.view');

  const canCreateAnnouncement = hasPermission('announcement.create');
  const canUpdateAnnouncement = hasPermission('announcement.update');
  const canChangeAnnouncementStatus = hasPermission('announcement.status');
  const canDeleteAnnouncement = hasPermission('announcement.delete');

  const canCreateBanner = hasPermission('banner.create');
  const canUpdateBanner = hasPermission('banner.update');
  const canChangeBannerStatus = hasPermission('banner.status');
  const canSortBanner = hasPermission('banner.sort');
  const canDeleteBanner = hasPermission('banner.delete');

  const [activeTab, setActiveTab] = useState<AggregateTab>('announcements');

  /* Announcements state */
  const [announcementKeywordInput, setAnnouncementKeywordInput] = useState('');
  const [announcementKeyword, setAnnouncementKeyword] = useState('');
  const [announcementCategory, setAnnouncementCategory] =
    useState<AnnouncementCategoryFilter>('all');
  const [announcementStatus, setAnnouncementStatus] =
    useState<AnnouncementStatusFilter>('all');
  const [announcementPage, setAnnouncementPage] = useState(1);
  const [announcementPageSize, setAnnouncementPageSize] = useState(10);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<AnnouncementItem | null>(null);
  const [announcementForm, setAnnouncementForm] =
    useState<AnnouncementFormState>(EMPTY_ANNOUNCEMENT_FORM);
  const [announcementFormErrors, setAnnouncementFormErrors] = useState<Record<string, string>>({});
  const [announcementDeleteTarget, setAnnouncementDeleteTarget] =
    useState<AnnouncementItem | null>(null);
  const [announcementDeleteError, setAnnouncementDeleteError] = useState<string | null>(null);
  const hydratedAnnouncementRef = useRef<number | null>(null);

  /* Banner state */
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerItem | null>(null);
  const [bannerForm, setBannerForm] = useState<BannerFormState>(EMPTY_BANNER_FORM);
  const [bannerFormErrors, setBannerFormErrors] = useState<Record<string, string>>({});
  const [bannerPreview, setBannerPreview] = useState('');
  const [bannerUploadProgress, setBannerUploadProgress] = useState<number | null>(null);
  const [bannerDeleteTarget, setBannerDeleteTarget] = useState<BannerItem | null>(null);
  const [bannerDeleteError, setBannerDeleteError] = useState<string | null>(null);
  const bannerFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveTab: AggregateTab | null =
    activeTab === 'announcements'
      ? canViewAnnouncements
        ? 'announcements'
        : canViewBanners
          ? 'banners'
          : null
      : canViewBanners
        ? 'banners'
        : canViewAnnouncements
          ? 'announcements'
          : null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAnnouncementKeyword(announcementKeywordInput.trim());
      setAnnouncementPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [announcementKeywordInput]);

  const announcementsQuery = useQuery({
    queryKey: [
      'admin',
      'announcements',
      'list',
      {
        announcementPage,
        announcementPageSize,
        announcementKeyword,
        announcementCategory,
        announcementStatus,
      },
    ],
    queryFn: () =>
      adminApi.announcements.list({
        page: announcementPage,
        page_size: announcementPageSize,
        keyword: announcementKeyword || undefined,
        category: announcementCategory === 'all' ? undefined : announcementCategory,
        status: announcementStatus === 'all' ? undefined : announcementStatus,
      }),
    enabled: canViewAnnouncements && effectiveTab === 'announcements',
    placeholderData: keepPreviousData,
  });

  const editDetailQuery = useQuery({
    queryKey: ['admin', 'announcements', 'detail', editingAnnouncement?.id],
    queryFn: () => adminApi.announcements.get(editingAnnouncement?.id as number),
    enabled: announcementModalOpen && editingAnnouncement !== null,
  });

  useEffect(() => {
    const detail = editDetailQuery.data;
    if (
      !announcementModalOpen ||
      !editingAnnouncement ||
      !detail ||
      detail.id !== editingAnnouncement.id
    ) {
      return;
    }
    if (hydratedAnnouncementRef.current === detail.id) {
      return;
    }
    hydratedAnnouncementRef.current = detail.id;
    setAnnouncementForm({
      title: detail.title ?? '',
      category: detail.category,
      content: detail.content ?? '',
      publisher: detail.publisher ?? '',
      is_pinned: Boolean(detail.is_pinned),
      status:
        detail.status === 'published'
          ? 'published'
          : 'draft',
    });
  }, [editDetailQuery.data, editingAnnouncement, announcementModalOpen]);

  const bannersQuery = useQuery({
    queryKey: ['admin', 'banners', 'list'],
    queryFn: fetchAllBannerItems,
    enabled: canViewBanners && effectiveTab === 'banners',
  });

  const invalidateAnnouncements = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
  };

  const invalidateBanners = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
  };

  /* Announcement mutations */
  const announcementSaveMutation = useMutation({
    mutationFn: async () => {
      const basePayload = {
        title: announcementForm.title.trim(),
        category: announcementForm.category,
        content: announcementForm.content.trim(),
        publisher: announcementForm.publisher.trim(),
        is_pinned: announcementForm.is_pinned,
      };
      if (editingAnnouncement) {
        const payload: UpdateAnnouncementPayload = basePayload;
        return adminApi.announcements.update(editingAnnouncement.id, payload);
      }
      const payload: CreateAnnouncementPayload = {
        ...basePayload,
        status: announcementForm.status,
      };
      return adminApi.announcements.create(payload);
    },
    onSuccess: () => {
      toast.success(editingAnnouncement ? '公告已更新' : '公告已创建');
      setAnnouncementModalOpen(false);
      setEditingAnnouncement(null);
      setAnnouncementFormErrors({});
      hydratedAnnouncementRef.current = null;
      invalidateAnnouncements();
    },
    onError: (error) => {
      setAnnouncementFormErrors((prev) => ({ ...prev, ...mapApiFieldErrors(error) }));
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const announcementStatusMutation = useMutation({
    mutationFn: ({ id, next }: { id: number; next: AnnouncementStatus }) =>
      adminApi.announcements.updateStatus(id, { status: next }),
    onSuccess: (_result, variables) => {
      toast.success(
        variables.next === 'published' ? '公告已发布' : '公告已撤回',
        variables.next === 'published'
          ? '该公告将在小程序端公告列表展示。'
          : '该公告已撤回，不再对外展示。',
      );
      invalidateAnnouncements();
    },
    onError: (error) => {
      toast.error('状态更新失败', getApiErrorMessage(error));
    },
  });

  const announcementDeleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.announcements.remove(id),
    onSuccess: () => {
      toast.success('公告已删除');
      setAnnouncementDeleteTarget(null);
      setAnnouncementDeleteError(null);
      if (
        announcementsQuery.data &&
        announcementsQuery.data.items.length === 1 &&
        announcementPage > 1
      ) {
        setAnnouncementPage(announcementPage - 1);
      }
      invalidateAnnouncements();
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '删除公告失败');
      setAnnouncementDeleteError(message);
      toast.error('删除失败', message);
    },
  });

  /* Banner mutations */
  const bannerUploadMutation = useMutation({
    mutationFn: (file: File) =>
      adminApi.media.uploadImage(file, 'banner', (progressEvent) => {
        if (progressEvent.total) {
          setBannerUploadProgress(
            Math.round((progressEvent.loaded / progressEvent.total) * 100),
          );
        }
      }),
    onSuccess: (result) => {
      setBannerForm((prev) => ({ ...prev, image_path: result.image_path }));
      setBannerPreview(result.image_url || resolveMediaUrl(result.image_path));
      setBannerFormErrors((prev) => {
        if (!('image_path' in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next.image_path;
        return next;
      });
      toast.success('轮播图片已上传');
    },
    onError: (error) => {
      toast.error('图片上传失败', getApiErrorMessage(error));
    },
    onSettled: () => {
      setBannerUploadProgress(null);
    },
  });

  const bannerSaveMutation = useMutation({
    mutationFn: async () => {
      const basePayload = {
        title: bannerForm.title.trim(),
        image_path: bannerForm.image_path.trim(),
        target_type: bannerForm.target_type,
        sort_order: Number(bannerForm.sort_order),
      };
      if (editingBanner) {
        const payload: UpdateBannerPayload = {
          ...basePayload,
          target_id:
            bannerForm.target_type === 'none' ? null : Number(bannerForm.target_id),
        };
        return adminApi.banners.update(editingBanner.id, payload);
      }
      const payload: CreateBannerPayload = {
        ...basePayload,
        ...(bannerForm.target_type === 'none'
          ? {}
          : { target_id: Number(bannerForm.target_id) }),
        is_enabled: true,
      };
      return adminApi.banners.create(payload);
    },
    onSuccess: () => {
      toast.success(editingBanner ? '轮播图已更新' : '轮播图已创建');
      setBannerModalOpen(false);
      setEditingBanner(null);
      setBannerFormErrors({});
      setBannerPreview('');
      invalidateBanners();
    },
    onError: (error) => {
      setBannerFormErrors((prev) => ({ ...prev, ...mapApiFieldErrors(error) }));
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const bannerStatusMutation = useMutation({
    mutationFn: ({ id, isEnabled }: { id: number; isEnabled: boolean }) =>
      adminApi.banners.updateStatus(id, { is_enabled: isEnabled }),
    onSuccess: (_result, variables) => {
      toast.success(variables.isEnabled ? '轮播图已启用' : '轮播图已停用');
      invalidateBanners();
    },
    onError: (error) => {
      toast.error('状态更新失败', getApiErrorMessage(error));
    },
  });

  const bannerSortMutation = useMutation({
    mutationFn: async ({ id, direction }: { id: number; direction: -1 | 1 }) => {
      const ordered = sortBannerItems(await fetchAllBannerItems());
      const index = ordered.findIndex((item) => item.id === id);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= ordered.length) {
        throw new Error('当前轮播图无法向该方向移动');
      }
      const next = [...ordered];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return adminApi.banners.sort({
        items: next.map((item, idx) => ({
          id: item.id,
          sort_order: idx + 1,
        })),
      });
    },
    onSuccess: () => {
      toast.success('轮播图排序已更新');
      invalidateBanners();
    },
    onError: (error) => {
      toast.error('排序更新失败', getApiErrorMessage(error));
    },
  });

  const bannerDeleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.banners.remove(id),
    onSuccess: () => {
      toast.success('轮播图已删除');
      setBannerDeleteTarget(null);
      setBannerDeleteError(null);
      invalidateBanners();
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '删除轮播图失败');
      setBannerDeleteError(message);
      toast.error('删除失败', message);
    },
  });

  if (!canViewAnnouncements && !canViewBanners) {
    return (
      <ForbiddenState description="当前账号无权访问公告与轮播管理，请联系超级管理员开通 announcement.view 或 banner.view 权限。" />
    );
  }

  const announcementItems = announcementsQuery.data?.items ?? [];
  const announcementPagination = announcementsQuery.data?.pagination;
  const bannerItems = sortBannerItems(bannersQuery.data ?? []);
  const activeQuery = effectiveTab === 'announcements' ? announcementsQuery : bannersQuery;
  const activeRefreshing = activeQuery.isFetching && !activeQuery.isPending;

  /* Announcement handlers */
  const resetAnnouncementFilters = () => {
    setAnnouncementKeywordInput('');
    setAnnouncementKeyword('');
    setAnnouncementCategory('all');
    setAnnouncementStatus('all');
    setAnnouncementPage(1);
  };

  const openCreateAnnouncementModal = () => {
    hydratedAnnouncementRef.current = null;
    setEditingAnnouncement(null);
    setAnnouncementForm(EMPTY_ANNOUNCEMENT_FORM);
    setAnnouncementFormErrors({});
    setAnnouncementModalOpen(true);
  };

  const openEditAnnouncementModal = (item: AnnouncementItem) => {
    hydratedAnnouncementRef.current = null;
    setEditingAnnouncement(item);
    setAnnouncementForm({
      title: item.title ?? '',
      category: item.category,
      content: item.content ?? '',
      publisher: item.publisher ?? '',
      is_pinned: Boolean(item.is_pinned),
      status: item.status === 'published' ? 'published' : 'draft',
    });
    setAnnouncementFormErrors({});
    setAnnouncementModalOpen(true);
  };

  const closeAnnouncementModal = () => {
    if (announcementSaveMutation.isPending) {
      return;
    }
    setAnnouncementModalOpen(false);
    setEditingAnnouncement(null);
    setAnnouncementFormErrors({});
    hydratedAnnouncementRef.current = null;
  };

  const updateAnnouncementField = <K extends keyof AnnouncementFormState>(
    key: K,
    value: AnnouncementFormState[K],
  ) => {
    setAnnouncementForm((prev) => ({ ...prev, [key]: value }));
    setAnnouncementFormErrors((prev) => {
      if (!(key in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleAnnouncementSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!announcementForm.title.trim()) {
      errors.title = '请输入公告标题';
    } else if (announcementForm.title.trim().length > 200) {
      errors.title = '公告标题长度不能超过 200 个字符';
    }
    if (!announcementForm.category) {
      errors.category = '请选择公告分类';
    }
    if (!announcementForm.publisher.trim()) {
      errors.publisher = '请输入发布机构';
    } else if (announcementForm.publisher.trim().length > 150) {
      errors.publisher = '发布机构长度不能超过 150 个字符';
    }
    if (!announcementForm.content.trim()) {
      errors.content = '请输入公告正文';
    }
    setAnnouncementFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    announcementSaveMutation.mutate();
  };

  /* Banner handlers */
  const openCreateBannerModal = () => {
    const maxSort = bannerItems.reduce((max, item) => Math.max(max, item.sort_order), 0);
    setEditingBanner(null);
    setBannerForm({
      ...EMPTY_BANNER_FORM,
      sort_order: String(bannerItems.length > 0 ? maxSort + 1 : 0),
    });
    setBannerFormErrors({});
    setBannerPreview('');
    setBannerModalOpen(true);
  };

  const openEditBannerModal = (item: BannerItem) => {
    const imagePath = item.image_path || item.image_url || '';
    setEditingBanner(item);
    setBannerForm({
      title: item.title ?? '',
      image_path: imagePath,
      target_type: item.target_type,
      target_id: item.target_id !== null && item.target_id !== undefined ? String(item.target_id) : '',
      sort_order: String(item.sort_order ?? 0),
    });
    setBannerFormErrors({});
    setBannerPreview(resolveMediaUrl(imagePath));
    setBannerModalOpen(true);
  };

  const closeBannerModal = () => {
    if (bannerSaveMutation.isPending || bannerUploadMutation.isPending) {
      return;
    }
    setBannerModalOpen(false);
    setEditingBanner(null);
    setBannerFormErrors({});
    setBannerPreview('');
  };

  const updateBannerField = <K extends keyof BannerFormState>(
    key: K,
    value: BannerFormState[K],
  ) => {
    setBannerForm((prev) => ({ ...prev, [key]: value }));
    setBannerFormErrors((prev) => {
      if (!(key in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleBannerFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.warning('仅支持 JPG / PNG / WebP 图片', '请选择符合要求的轮播图片。');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      toast.warning('图片大小超出限制', '单张轮播图片不能超过 10 MB。');
      return;
    }
    bannerUploadMutation.mutate(file);
  };

  const handleBannerSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!bannerForm.title.trim()) {
      errors.title = '请输入轮播图标题';
    } else if (bannerForm.title.trim().length > 120) {
      errors.title = '轮播图标题长度不能超过 120 个字符';
    }
    if (!bannerForm.image_path.trim()) {
      errors.image_path = '请上传轮播图片';
    }
    if (!BANNER_TARGET_TYPES.includes(bannerForm.target_type)) {
      errors.target_type = '不支持的跳转类型';
    }
    if (bannerForm.target_type !== 'none') {
      const targetId = Number(bannerForm.target_id);
      if (
        bannerForm.target_id.trim() === '' ||
        !Number.isInteger(targetId) ||
        targetId < 1
      ) {
        errors.target_id = '请填写有效的目标记录 ID';
      }
    }
    const sortOrder = Number(bannerForm.sort_order);
    if (
      bannerForm.sort_order.trim() === '' ||
      !Number.isInteger(sortOrder) ||
      sortOrder < 0
    ) {
      errors.sort_order = '排序值需为非负整数';
    }
    setBannerFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    bannerSaveMutation.mutate();
  };

  const bannerImageUrl = bannerPreview || resolveMediaUrl(bannerForm.image_path);

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Announcements &amp; Banners · 公告与轮播
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            公告与首页轮播管理
          </h2>
          <p className="max-w-2xl text-xs leading-[18px] text-muted-foreground">
            管理公告通知的发布、撤回与置顶，以及首页轮播图的图片、跳转目标与展示顺序。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            loading={activeRefreshing}
            disabled={!effectiveTab}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => {
              if (!effectiveTab) return;
              void activeQuery.refetch();
            }}
          >
            刷新列表
          </Button>
          {effectiveTab === 'announcements' && canCreateAnnouncement ? (
            <Button
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateAnnouncementModal}
            >
              新建公告
            </Button>
          ) : null}
          {effectiveTab === 'banners' && canCreateBanner ? (
            <Button
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateBannerModal}
            >
              新增轮播图
            </Button>
          ) : null}
        </div>
      </section>

      <Card className="overflow-hidden">
        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 pt-4 sm:px-6">
          {canViewAnnouncements ? (
            <button
              type="button"
              onClick={() => setActiveTab('announcements')}
              aria-pressed={effectiveTab === 'announcements'}
              className={
                effectiveTab === 'announcements'
                  ? 'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 border-primary px-3 text-sm font-medium text-primary transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  : 'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-state hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
              }
            >
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              公告通知
              {effectiveTab === 'announcements' ? (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
            </button>
          ) : null}
          {canViewBanners ? (
            <button
              type="button"
              onClick={() => setActiveTab('banners')}
              aria-pressed={effectiveTab === 'banners'}
              className={
                effectiveTab === 'banners'
                  ? 'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 border-primary px-3 text-sm font-medium text-primary transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                  : 'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-state hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
              }
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              首页轮播图
              {effectiveTab === 'banners' ? (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
            </button>
          ) : null}
        </div>

        {effectiveTab === 'announcements' ? (
          <>
            {/* Announcement filters */}
            <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Input
                  label="搜索公告"
                  leftIcon={Search}
                  placeholder="标题 / 发布机构 / 正文关键词"
                  value={announcementKeywordInput}
                  onChange={(event) => setAnnouncementKeywordInput(event.target.value)}
                />
                <Select
                  label="公告分类"
                  value={announcementCategory}
                  onChange={(event) => {
                    setAnnouncementCategory(event.target.value as AnnouncementCategoryFilter);
                    setAnnouncementPage(1);
                  }}
                >
                  <option value="all">全部分类</option>
                  {(Object.keys(ANNOUNCEMENT_CATEGORY_LABELS) as AnnouncementCategory[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {ANNOUNCEMENT_CATEGORY_LABELS[key]}
                      </option>
                    ),
                  )}
                </Select>
                <Select
                  label="公告状态"
                  value={announcementStatus}
                  onChange={(event) => {
                    setAnnouncementStatus(event.target.value as AnnouncementStatusFilter);
                    setAnnouncementPage(1);
                  }}
                >
                  <option value="all">全部状态</option>
                  <option value="draft">草稿</option>
                  <option value="published">已发布</option>
                  <option value="withdrawn">已撤回</option>
                </Select>
                <div className="flex items-end justify-end">
                  <Button variant="ghost" size="md" onClick={resetAnnouncementFilters}>
                    重置筛选
                  </Button>
                </div>
              </div>
              <p className="numeric-tabular mt-3 text-xs text-muted-foreground">
                当前筛选共 {formatNumber(announcementPagination?.total ?? 0)} 条公告
              </p>
            </div>

            {/* Announcements table */}
            {announcementsQuery.isPending ? (
              <div className="p-4 sm:p-6">
                <LoadingState
                  compact
                  title="正在加载公告通知…"
                  description="正在获取公告列表、发布状态与浏览量。"
                />
              </div>
            ) : announcementsQuery.isError ? (
              <div className="p-4 sm:p-6">
                {announcementsQuery.error instanceof ApiError &&
                announcementsQuery.error.isForbidden ? (
                  <ForbiddenState
                    compact
                    description="当前账号无权查看公告通知，请联系超级管理员开通 announcement.view 权限。"
                  />
                ) : (
                  <ErrorState
                    compact
                    description={getApiErrorMessage(
                      announcementsQuery.error,
                      '公告列表加载失败，请稍后重试。',
                    )}
                    onRetry={() => void announcementsQuery.refetch()}
                  />
                )}
              </div>
            ) : announcementItems.length === 0 ? (
              <div className="p-4 sm:p-6">
                <EmptyState
                  compact
                  title="暂无公告通知"
                  description={
                    announcementKeyword ||
                    announcementCategory !== 'all' ||
                    announcementStatus !== 'all'
                      ? '当前筛选条件下没有匹配的公告通知。'
                      : '还没有创建公告通知，创建并发布后即可在小程序端展示。'
                  }
                  action={
                    canCreateAnnouncement ? (
                      <Button
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={openCreateAnnouncementModal}
                      >
                        新建公告
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium sm:px-6">公告标题</th>
                        <th className="px-4 py-3 font-medium">分类</th>
                        <th className="px-4 py-3 font-medium">发布机构</th>
                        <th className="px-4 py-3 text-right font-medium">浏览量</th>
                        <th className="px-4 py-3 font-medium">发布时间</th>
                        <th className="px-4 py-3 font-medium">状态</th>
                        <th className="px-4 py-3 text-right font-medium sm:px-6">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {announcementItems.map((item) => {
                        const statusMeta = ANNOUNCEMENT_STATUS_META[item.status] ?? {
                          label: item.status,
                          variant: 'neutral' as BadgeVariant,
                        };
                        const statusUpdating =
                          announcementStatusMutation.isPending &&
                          announcementStatusMutation.variables?.id === item.id;
                        const isPublished = item.status === 'published';

                        return (
                          <tr
                            key={item.id}
                            className="align-top transition-colors hover:bg-surface-low/60"
                          >
                            <td className="px-4 py-3.5 sm:px-6">
                              <div className="flex flex-col gap-1.5">
                                <p className="max-w-[340px] font-medium text-foreground">
                                  {item.title}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {item.is_pinned ? (
                                    <Badge variant="primary" size="sm">
                                      <Pin className="h-3 w-3" aria-hidden="true" />
                                      置顶
                                    </Badge>
                                  ) : null}
                                  <span className="text-[11px] text-muted-foreground">
                                    公告 ID #{item.id}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-foreground">
                              {ANNOUNCEMENT_CATEGORY_LABELS[item.category] ?? item.category}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-foreground">
                              {item.publisher || '—'}
                            </td>
                            <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-xs text-foreground">
                              {formatNumber(item.view_count)}
                            </td>
                            <td className="numeric-tabular px-4 py-3.5 font-mono text-xs text-muted-foreground">
                              {formatDateTime(item.published_at)}
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge variant={statusMeta.variant} size="sm" dot>
                                {statusMeta.label}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5 sm:px-6">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {canUpdateAnnouncement ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                    onClick={() => openEditAnnouncementModal(item)}
                                  >
                                    编辑
                                  </Button>
                                ) : null}
                                {canChangeAnnouncementStatus ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    loading={statusUpdating}
                                    leftIcon={
                                      isPublished ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Send className="h-3.5 w-3.5" />
                                      )
                                    }
                                    onClick={() =>
                                      announcementStatusMutation.mutate({
                                        id: item.id,
                                        next: isPublished ? 'withdrawn' : 'published',
                                      })
                                    }
                                  >
                                    {isPublished ? '撤回' : '发布'}
                                  </Button>
                                ) : null}
                                {canDeleteAnnouncement ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive-container"
                                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                    onClick={() => {
                                      setAnnouncementDeleteError(null);
                                      setAnnouncementDeleteTarget(item);
                                    }}
                                  >
                                    删除
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {announcementPagination ? (
                  <Pagination
                    page={announcementPage}
                    pageSize={announcementPageSize}
                    total={announcementPagination.total}
                    totalPages={announcementPagination.total_pages}
                    onChange={setAnnouncementPage}
                    onPageSizeChange={(nextSize) => {
                      setAnnouncementPageSize(nextSize);
                      setAnnouncementPage(1);
                    }}
                  />
                ) : null}
              </>
            )}
          </>
        ) : (
          <>
            {/* Banners table */}
            {bannersQuery.isPending ? (
              <div className="p-4 sm:p-6">
                <LoadingState
                  compact
                  title="正在加载首页轮播图…"
                  description="正在获取轮播图列表与展示顺序。"
                />
              </div>
            ) : bannersQuery.isError ? (
              <div className="p-4 sm:p-6">
                {bannersQuery.error instanceof ApiError && bannersQuery.error.isForbidden ? (
                  <ForbiddenState
                    compact
                    description="当前账号无权查看首页轮播图，请联系超级管理员开通 banner.view 权限。"
                  />
                ) : (
                  <ErrorState
                    compact
                    description={getApiErrorMessage(
                      bannersQuery.error,
                      '轮播图列表加载失败，请稍后重试。',
                    )}
                    onRetry={() => void bannersQuery.refetch()}
                  />
                )}
              </div>
            ) : bannerItems.length === 0 ? (
              <div className="p-4 sm:p-6">
                <EmptyState
                  compact
                  title="暂无首页轮播图"
                  description="还没有配置首页轮播图，新增并启用后即可在小程序首页展示。"
                  action={
                    canCreateBanner ? (
                      <Button
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={openCreateBannerModal}
                      >
                        新增轮播图
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div>
                <div className="border-b border-outline-variant px-4 py-3 text-xs text-muted-foreground sm:px-6">
                  共 {formatNumber(bannerItems.length)} 张轮播图，按排序值由小到大展示；上移 / 下移会重新提交全量排序。
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1100px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium sm:px-6">轮播图片</th>
                        <th className="px-4 py-3 font-medium">标题</th>
                        <th className="px-4 py-3 font-medium">跳转目标</th>
                        <th className="px-4 py-3 font-medium">排序</th>
                        <th className="px-4 py-3 font-medium">状态</th>
                        <th className="px-4 py-3 text-right font-medium sm:px-6">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/60">
                      {bannerItems.map((banner, index) => {
                        const imageUrl = resolveMediaUrl(banner.image_path || banner.image_url);
                        const statusUpdating =
                          bannerStatusMutation.isPending &&
                          bannerStatusMutation.variables?.id === banner.id;
                        const sortPendingUp =
                          bannerSortMutation.isPending &&
                          bannerSortMutation.variables?.id === banner.id &&
                          bannerSortMutation.variables?.direction === -1;
                        const sortPendingDown =
                          bannerSortMutation.isPending &&
                          bannerSortMutation.variables?.id === banner.id &&
                          bannerSortMutation.variables?.direction === 1;

                        return (
                          <tr
                            key={banner.id}
                            className="align-middle transition-colors hover:bg-surface-low/60"
                          >
                            <td className="px-4 py-3 sm:px-6">
                              <div className="h-16 w-28 overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                                {imageUrl ? (
                                  <img
                                    src={imageUrl}
                                    alt={banner.title}
                                    className="h-full w-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <span className="flex h-full w-full items-center justify-center text-outline">
                                    <ImageIcon className="h-5 w-5" aria-hidden="true" />
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="max-w-[220px] font-medium text-foreground">
                                {banner.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                轮播图 ID #{banner.id}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1 text-xs">
                                <span className="text-foreground">
                                  {BANNER_TARGET_LABELS[banner.target_type] ??
                                    banner.target_type}
                                  {banner.target_type !== 'none' && banner.target_id !== null
                                    ? ` #${banner.target_id}`
                                    : ''}
                                </span>
                                {banner.target_summary ? (
                                  <span className="max-w-[220px] truncate text-muted-foreground">
                                    {banner.target_summary}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="numeric-tabular inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-outline-variant bg-surface-low px-2 font-mono text-xs font-semibold text-foreground">
                                  {formatNumber(banner.sort_order)}
                                </span>
                                {canSortBanner ? (
                                  <div className="flex items-center gap-1">
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label="上移轮播图"
                                      disabled={
                                        index === 0 || bannerSortMutation.isPending
                                      }
                                      loading={sortPendingUp}
                                      onClick={() =>
                                        bannerSortMutation.mutate({
                                          id: banner.id,
                                          direction: -1,
                                        })
                                      }
                                    >
                                      <ArrowUp className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label="下移轮播图"
                                      disabled={
                                        index === bannerItems.length - 1 ||
                                        bannerSortMutation.isPending
                                      }
                                      loading={sortPendingDown}
                                      onClick={() =>
                                        bannerSortMutation.mutate({
                                          id: banner.id,
                                          direction: 1,
                                        })
                                      }
                                    >
                                      <ArrowDown className="h-4 w-4" />
                                    </Button>
                                  </div>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <Badge
                                variant={banner.is_enabled ? 'success' : 'neutral'}
                                size="sm"
                                dot
                              >
                                {banner.is_enabled ? '启用' : '停用'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 sm:px-6">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {canUpdateBanner ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                    onClick={() => openEditBannerModal(banner)}
                                  >
                                    编辑
                                  </Button>
                                ) : null}
                                {canChangeBannerStatus ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    loading={statusUpdating}
                                    leftIcon={
                                      banner.is_enabled ? (
                                        <PowerOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Power className="h-3.5 w-3.5" />
                                      )
                                    }
                                    onClick={() =>
                                      bannerStatusMutation.mutate({
                                        id: banner.id,
                                        isEnabled: !banner.is_enabled,
                                      })
                                    }
                                  >
                                    {banner.is_enabled ? '停用' : '启用'}
                                  </Button>
                                ) : null}
                                {canDeleteBanner ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive-container"
                                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                    onClick={() => {
                                      setBannerDeleteError(null);
                                      setBannerDeleteTarget(banner);
                                    }}
                                  >
                                    删除
                                  </Button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Announcement create / edit modal */}
      <Modal
        open={announcementModalOpen}
        onClose={closeAnnouncementModal}
        title={editingAnnouncement ? '编辑公告' : '新建公告'}
        description={
          editingAnnouncement
            ? '修改公告标题、分类、正文、发布机构与置顶设置；发布/撤回请在公告列表操作。'
            : '填写公告内容，可选择保存为草稿或直接发布。'
        }
        size="lg"
        dismissible={!announcementSaveMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={announcementSaveMutation.isPending}
              onClick={closeAnnouncementModal}
            >
              取消
            </Button>
            <Button
              type="submit"
              form="announcement-form"
              loading={announcementSaveMutation.isPending}
              disabled={
                editingAnnouncement !== null &&
                (editDetailQuery.isPending || editDetailQuery.isError)
              }
            >
              {editingAnnouncement ? '保存修改' : '保存公告'}
            </Button>
          </>
        }
      >
        {editingAnnouncement !== null && editDetailQuery.isPending ? (
          <LoadingState
            compact
            className="rounded-none border-0 shadow-none"
            title="正在加载公告详情…"
            description="正在获取公告完整内容。"
          />
        ) : editingAnnouncement !== null && editDetailQuery.isError ? (
          <ErrorState
            compact
            className="rounded-none border-0 shadow-none"
            description={getApiErrorMessage(editDetailQuery.error, '公告详情加载失败，请稍后重试。')}
            onRetry={() => void editDetailQuery.refetch()}
          />
        ) : (
          <form
            id="announcement-form"
            onSubmit={handleAnnouncementSubmit}
            noValidate
            className="flex flex-col gap-4"
          >
            <Input
              label="公告标题"
              required
              value={announcementForm.title}
              placeholder="请输入公告标题"
              maxLength={200}
              error={announcementFormErrors.title}
              disabled={announcementSaveMutation.isPending}
              onChange={(event) => updateAnnouncementField('title', event.target.value)}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="公告分类"
                required
                value={announcementForm.category}
                error={announcementFormErrors.category}
                disabled={announcementSaveMutation.isPending}
                onChange={(event) =>
                  updateAnnouncementField(
                    'category',
                    event.target.value as AnnouncementCategory,
                  )
                }
              >
                {(Object.keys(ANNOUNCEMENT_CATEGORY_LABELS) as AnnouncementCategory[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {ANNOUNCEMENT_CATEGORY_LABELS[key]}
                    </option>
                  ),
                )}
              </Select>
              <Input
                label="发布机构"
                required
                value={announcementForm.publisher}
                placeholder="例如 青麓标本馆"
                maxLength={150}
                error={announcementFormErrors.publisher}
                disabled={announcementSaveMutation.isPending}
                onChange={(event) => updateAnnouncementField('publisher', event.target.value)}
              />
            </div>
            <Textarea
              label="公告正文（HTML）"
              required
              rows={10}
              value={announcementForm.content}
              placeholder="请输入公告正文内容，支持基础 HTML 标签"
              error={announcementFormErrors.content}
              disabled={announcementSaveMutation.isPending}
              onChange={(event) => updateAnnouncementField('content', event.target.value)}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {!editingAnnouncement ? (
                <Select
                  label="保存状态"
                  value={announcementForm.status}
                  hint="草稿仅后台可见，发布后在小程序端展示"
                  error={announcementFormErrors.status}
                  disabled={announcementSaveMutation.isPending}
                  onChange={(event) =>
                    updateAnnouncementField(
                      'status',
                      event.target.value as PublishableAnnouncementStatus,
                    )
                  }
                >
                  <option value="draft">保存为草稿</option>
                  <option value="published">保存并发布</option>
                </Select>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-foreground">当前状态</span>
                  <div className="flex h-10 items-center rounded-md border border-outline-variant bg-surface-container px-3 text-sm text-muted-foreground">
                    {editingAnnouncement
                      ? ANNOUNCEMENT_STATUS_META[editingAnnouncement.status]?.label ??
                        editingAnnouncement.status
                      : '—'}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    发布 / 撤回请通过公告列表的状态按钮操作
                  </p>
                </div>
              )}
              <label className="flex items-start gap-2.5 self-start rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 sm:mt-6">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
                  checked={announcementForm.is_pinned}
                  disabled={announcementSaveMutation.isPending}
                  onChange={(event) =>
                    updateAnnouncementField('is_pinned', event.target.checked)
                  }
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">置顶公告</span>
                  <span className="text-xs leading-[18px] text-muted-foreground">
                    置顶公告将在小程序端公告列表中优先展示。
                  </span>
                </span>
              </label>
            </div>
          </form>
        )}
      </Modal>

      {/* Announcement delete confirm modal */}
      <Modal
        open={Boolean(announcementDeleteTarget)}
        onClose={() => {
          if (!announcementDeleteMutation.isPending) {
            setAnnouncementDeleteTarget(null);
            setAnnouncementDeleteError(null);
          }
        }}
        title="确认删除公告"
        description="删除后该公告将不再出现在列表中。"
        size="sm"
        dismissible={!announcementDeleteMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={announcementDeleteMutation.isPending}
              onClick={() => {
                setAnnouncementDeleteTarget(null);
                setAnnouncementDeleteError(null);
              }}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={announcementDeleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (announcementDeleteTarget) {
                  announcementDeleteMutation.mutate(announcementDeleteTarget.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {announcementDeleteTarget ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>确认删除公告「{announcementDeleteTarget.title}」吗？该操作不可撤销。</span>
            </div>
            {announcementDeleteError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                {announcementDeleteError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Banner create / edit modal */}
      <Modal
        open={bannerModalOpen}
        onClose={closeBannerModal}
        title={editingBanner ? '编辑轮播图' : '新增轮播图'}
        description="维护轮播图标题、图片、跳转目标与排序；启停请通过轮播列表操作。"
        size="lg"
        dismissible={!bannerSaveMutation.isPending && !bannerUploadMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={bannerSaveMutation.isPending || bannerUploadMutation.isPending}
              onClick={closeBannerModal}
            >
              取消
            </Button>
            <Button
              type="submit"
              form="banner-form"
              loading={bannerSaveMutation.isPending}
              disabled={bannerUploadMutation.isPending}
            >
              {editingBanner ? '保存修改' : '创建轮播图'}
            </Button>
          </>
        }
      >
        <form
          id="banner-form"
          onSubmit={handleBannerSubmit}
          noValidate
          className="flex flex-col gap-4"
        >
          <Input
            label="轮播图标题"
            required
            value={bannerForm.title}
            placeholder="请输入轮播图标题"
            maxLength={120}
            error={bannerFormErrors.title}
            disabled={bannerSaveMutation.isPending}
            onChange={(event) => updateBannerField('title', event.target.value)}
          />

          <div className="flex flex-col gap-3">
            <span className="text-xs font-medium text-foreground">
              轮播图片<span className="ml-0.5 text-destructive">*</span>
            </span>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="aspect-[16/9] w-full max-w-sm overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                {bannerImageUrl ? (
                  <img
                    src={bannerImageUrl}
                    alt="轮播图预览"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-outline">
                    <ImageIcon className="h-8 w-8" aria-hidden="true" />
                    <span className="text-xs">暂无轮播图片</span>
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-3">
                {bannerUploadMutation.isPending ? (
                  <span className="numeric-tabular text-xs text-muted-foreground">
                    上传中{bannerUploadProgress !== null ? ` ${bannerUploadProgress}%` : '…'}
                  </span>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={bannerFileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleBannerFileChange}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    loading={bannerUploadMutation.isPending}
                    leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                    onClick={() => bannerFileInputRef.current?.click()}
                  >
                    {bannerForm.image_path ? '更换图片' : '上传图片'}
                  </Button>
                  {bannerForm.image_path ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive-container"
                      disabled={bannerUploadMutation.isPending}
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => {
                        updateBannerField('image_path', '');
                        setBannerPreview('');
                      }}
                    >
                      移除图片
                    </Button>
                  ) : null}
                </div>
                <p className="text-xs leading-[18px] text-muted-foreground">
                  支持 JPG / PNG / WebP，单张不超过 10 MB；上传成功后自动回填图片路径。
                </p>
                {bannerForm.image_path ? (
                  <p className="break-all font-mono text-[11px] text-muted-foreground">
                    {bannerForm.image_path}
                  </p>
                ) : null}
                {bannerFormErrors.image_path ? (
                  <p className="text-xs text-destructive" role="alert">
                    {bannerFormErrors.image_path}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="跳转类型"
              required
              value={bannerForm.target_type}
              error={bannerFormErrors.target_type}
              disabled={bannerSaveMutation.isPending}
              onChange={(event) => {
                const nextType = event.target.value as BannerTargetType;
                updateBannerField('target_type', nextType);
                if (nextType === 'none') {
                  updateBannerField('target_id', '');
                }
              }}
            >
              {BANNER_TARGET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {BANNER_TARGET_LABELS[type]}
                </option>
              ))}
            </Select>
            <Input
              label="目标 ID"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required={bannerForm.target_type !== 'none'}
              value={bannerForm.target_id}
              disabled={
                bannerForm.target_type === 'none' || bannerSaveMutation.isPending
              }
              placeholder={
                bannerForm.target_type === 'none' ? '无跳转无需填写' : '请输入目标记录 ID'
              }
              hint={
                bannerForm.target_type === 'none'
                  ? '选择“无跳转”时无需填写目标 ID'
                  : `请填写对应${BANNER_TARGET_LABELS[bannerForm.target_type]}记录的主键 ID`
              }
              error={bannerFormErrors.target_id}
              onChange={(event) => updateBannerField('target_id', event.target.value)}
            />
          </div>

          <Input
            label="排序值"
            type="number"
            min={0}
            step={1}
            value={bannerForm.sort_order}
            hint="数值越小越靠前；也可在列表中使用上移 / 下移调整全量排序"
            error={bannerFormErrors.sort_order}
            disabled={bannerSaveMutation.isPending}
            onChange={(event) => updateBannerField('sort_order', event.target.value)}
          />
        </form>
      </Modal>

      {/* Banner delete confirm modal */}
      <Modal
        open={Boolean(bannerDeleteTarget)}
        onClose={() => {
          if (!bannerDeleteMutation.isPending) {
            setBannerDeleteTarget(null);
            setBannerDeleteError(null);
          }
        }}
        title="确认删除轮播图"
        description="删除后该轮播图将不再出现在首页轮播中，排序将重新计算。"
        size="sm"
        dismissible={!bannerDeleteMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={bannerDeleteMutation.isPending}
              onClick={() => {
                setBannerDeleteTarget(null);
                setBannerDeleteError(null);
              }}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={bannerDeleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (bannerDeleteTarget) {
                  bannerDeleteMutation.mutate(bannerDeleteTarget.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {bannerDeleteTarget ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>确认删除轮播图「{bannerDeleteTarget.title}」吗？该操作不可撤销。</span>
            </div>
            {bannerDeleteError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                {bannerDeleteError}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default AnnouncementsPage;
