import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Image as ImageIcon,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  adminApi,
  type AnnouncementCategory,
  type AnnouncementItem,
  type AnnouncementListParams,
  type AnnouncementStatus,
  type BannerItem,
  type BannerTargetType,
  type CreateAnnouncementPayload,
  type CreateBannerPayload,
  type UpdateAnnouncementPayload,
  type UpdateBannerPayload,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { formatDateTime, resolveMediaUrl } from '../lib/utils';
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

/* ==================================================================
 * Shared metadata & helpers
 * ================================================================== */

const ANNOUNCEMENT_CATEGORIES: Array<{ value: AnnouncementCategory; label: string }> = [
  { value: 'open_notice', label: '开放通知' },
  { value: 'visit_notice', label: '参观通知' },
  { value: 'activity_notice', label: '活动通知' },
  { value: 'closure_notice', label: '闭馆通知' },
  { value: 'other_notice', label: '其他通知' },
];

const ANNOUNCEMENT_STATUSES: Array<{ value: AnnouncementStatus; label: string }> = [
  { value: 'draft', label: '草稿' },
  { value: 'published', label: '已发布' },
  { value: 'withdrawn', label: '已撤回' },
];

const BANNER_TARGET_TYPES: Array<{ value: BannerTargetType; label: string }> = [
  { value: 'none', label: '不跳转' },
  { value: 'announcement', label: '公告通知' },
  { value: 'activity', label: '科普活动' },
  { value: 'article', label: '科普文章' },
  { value: 'specimen', label: '标本详情' },
];

function announcementCategoryLabel(category: AnnouncementCategory): string {
  return ANNOUNCEMENT_CATEGORIES.find((item) => item.value === category)?.label ?? category;
}

function bannerTargetLabel(targetType: BannerTargetType): string {
  return BANNER_TARGET_TYPES.find((item) => item.value === targetType)?.label ?? targetType;
}

function announcementStatusMeta(status: AnnouncementStatus): { label: string; variant: BadgeVariant } {
  switch (status) {
    case 'draft':
      return { label: '草稿', variant: 'neutral' };
    case 'published':
      return { label: '已发布', variant: 'success' };
    case 'withdrawn':
      return { label: '已撤回', variant: 'warning' };
    default:
      return { label: status, variant: 'neutral' };
  }
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const firstFieldError = error.fieldErrors
      ? Object.values(error.fieldErrors)
          .flat()
          .find((message) => Boolean(message))
      : undefined;
    return firstFieldError || error.message || fallback;
  }
  return getApiErrorMessage(error, fallback);
}

function extractFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.fieldErrors) {
    return {};
  }
  const mapped: Record<string, string> = {};
  Object.entries(error.fieldErrors).forEach(([key, messages]) => {
    const first = messages?.find((message) => Boolean(message));
    if (first) mapped[key] = first;
  });
  return mapped;
}

async function fetchAllBanners(): Promise<BannerItem[]> {
  const all: BannerItem[] = [];
  let page = 1;

  while (page <= 50) {
    const result = await adminApi.banners.list({ page, page_size: 100 });
    all.push(...result.items);
    if (!result.pagination.has_more || result.items.length === 0) {
      break;
    }
    page += 1;
  }

  return all.sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
}

/* ==================================================================
 * Announcement create / edit modal
 * ================================================================== */

type AnnouncementSubmitInput =
  | { mode: 'create'; payload: CreateAnnouncementPayload }
  | { mode: 'edit'; id: number; payload: UpdateAnnouncementPayload };

function AnnouncementFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: AnnouncementItem | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('open_notice');
  const [publisher, setPublisher] = useState('');
  const [content, setContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const detailQuery = useQuery({
    queryKey: ['admin', 'announcements', 'detail', editing?.id],
    queryFn: () => adminApi.announcements.get(editing!.id),
    enabled: open && Boolean(editing),
  });

  useEffect(() => {
    if (!open) return;
    setFormError('');
    setFieldErrors({});
    if (editing) {
      setTitle(editing.title);
      setCategory(editing.category);
      setPublisher(editing.publisher ?? '');
      setContent(editing.content ?? '');
      setIsPinned(editing.is_pinned);
    } else {
      setTitle('');
      setCategory('open_notice');
      setPublisher('');
      setContent('');
      setIsPinned(false);
    }
  }, [open, editing]);

  useEffect(() => {
    if (!open || !editing || !detailQuery.data) return;
    const detail = detailQuery.data;
    setTitle(detail.title);
    setCategory(detail.category);
    setPublisher(detail.publisher ?? '');
    setContent(detail.content ?? '');
    setIsPinned(detail.is_pinned);
  }, [open, editing, detailQuery.data]);

  const mutation = useMutation({
    mutationFn: async (input: AnnouncementSubmitInput): Promise<unknown> => {
      if (input.mode === 'edit') {
        return adminApi.announcements.update(input.id, input.payload);
      }
      return adminApi.announcements.create(input.payload);
    },
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
      toast.success(
        input.mode === 'edit' ? '公告已更新' : '公告已创建',
        input.payload.title,
      );
      onClose();
    },
    onError: (error) => {
      setFieldErrors(extractFieldErrors(error));
      setFormError(extractErrorMessage(error, '公告保存失败，请检查填写内容后重试'));
    },
  });

  const pending = mutation.isPending;
  const detailLoading = Boolean(editing) && detailQuery.isPending;
  const detailError = Boolean(editing) && detailQuery.isError;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    const trimmedPublisher = publisher.trim();
    const trimmedContent = content.trim();

    if (!trimmedTitle) nextErrors.title = '请填写公告标题';
    if (!trimmedPublisher) nextErrors.publisher = '请填写发布人 / 发布单位';
    if (!trimmedContent) nextErrors.content = '请填写公告正文内容';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});

    if (editing) {
      mutation.mutate({
        mode: 'edit',
        id: editing.id,
        payload: {
          title: trimmedTitle,
          category,
          content: trimmedContent,
          publisher: trimmedPublisher,
          is_pinned: isPinned,
        },
      });
    } else {
      mutation.mutate({
        mode: 'create',
        payload: {
          title: trimmedTitle,
          category,
          content: trimmedContent,
          publisher: trimmedPublisher,
          is_pinned: isPinned,
          status: 'draft',
        },
      });
    }
  };

  const safeClose = () => {
    if (!pending) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={safeClose}
      dismissible={!pending}
      size="lg"
      title={editing ? '编辑公告通知' : '新建公告通知'}
      description={
        editing
          ? '修改公告基本信息与正文内容，发布状态请通过列表中的发布/撤回操作调整。'
          : '创建公告后默认为草稿状态，可在列表中执行发布操作。'
      }
      footer={
        <>
          <Button variant="outline" onClick={safeClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="announcement-form"
            loading={pending}
            disabled={detailLoading || detailError}
          >
            {editing ? '保存修改' : '创建公告'}
          </Button>
        </>
      }
    >
      {detailLoading ? (
        <LoadingState compact title="正在加载公告详情…" />
      ) : detailError ? (
        <ErrorState
          compact
          description={
            detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : '公告详情加载失败，请稍后重试。'
          }
          onRetry={() => void detailQuery.refetch()}
        />
      ) : (
        <form id="announcement-form" className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
            >
              {formError}
            </div>
          ) : null}

          <Input
            label="公告标题"
            required
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: '' }));
            }}
            placeholder="请输入公告标题"
            maxLength={150}
            error={fieldErrors.title}
            disabled={pending}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="公告分类"
              required
              value={category}
              onChange={(event) => setCategory(event.target.value as AnnouncementCategory)}
              error={fieldErrors.category}
              disabled={pending}
            >
              {ANNOUNCEMENT_CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
            <Input
              label="发布人 / 发布单位"
              required
              value={publisher}
              onChange={(event) => {
                setPublisher(event.target.value);
                if (fieldErrors.publisher) setFieldErrors((prev) => ({ ...prev, publisher: '' }));
              }}
              placeholder="例如：校博物馆办公室"
              maxLength={100}
              error={fieldErrors.publisher}
              disabled={pending}
            />
          </div>

          <Textarea
            label="公告正文"
            required
            rows={8}
            value={content}
            onChange={(event) => {
              setContent(event.target.value);
              if (fieldErrors.content) setFieldErrors((prev) => ({ ...prev, content: '' }));
            }}
            placeholder="请输入公告正文内容"
            error={fieldErrors.content}
            disabled={pending}
          />

          <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(event) => setIsPinned(event.target.checked)}
              disabled={pending}
              className="h-4 w-4 rounded border-outline-variant accent-primary"
            />
            置顶展示该公告
          </label>
        </form>
      )}
    </Modal>
  );
}

/* ==================================================================
 * Banner create / edit modal
 * ================================================================== */

type BannerSubmitInput =
  | { mode: 'create'; payload: CreateBannerPayload }
  | { mode: 'edit'; id: number; payload: UpdateBannerPayload };

function BannerFormModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing: BannerItem | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [title, setTitle] = useState('');
  const [imagePath, setImagePath] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<BannerTargetType>('none');
  const [targetId, setTargetId] = useState('');
  const [sortOrder, setSortOrder] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const uploadMutation = useMutation({
    mutationFn: (file: File) => adminApi.media.uploadImage(file, 'banner'),
    onSuccess: (result) => {
      setImagePath(result.image_path);
      setImageUrl(result.image_url);
      setFormError('');
      setFieldErrors((prev) => ({ ...prev, image_path: '' }));
      toast.success('轮播图图片上传成功');
    },
    onError: (error) => {
      setFormError(extractErrorMessage(error, '图片上传失败，请检查文件后重试'));
    },
  });

  useEffect(() => {
    if (!open) return;
    setFormError('');
    setFieldErrors({});
    uploadMutation.reset();
    if (editing) {
      setTitle(editing.title);
      setImagePath(editing.image_path ?? '');
      setImageUrl(editing.image_url ?? null);
      setTargetType(editing.target_type);
      setTargetId(editing.target_id !== null && editing.target_id !== undefined ? String(editing.target_id) : '');
      setSortOrder(String(editing.sort_order ?? 0));
      setIsEnabled(editing.is_enabled);
    } else {
      setTitle('');
      setImagePath('');
      setImageUrl(null);
      setTargetType('none');
      setTargetId('');
      setSortOrder('');
      setIsEnabled(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  const mutation = useMutation({
    mutationFn: async (input: BannerSubmitInput): Promise<unknown> => {
      if (input.mode === 'edit') {
        return adminApi.banners.update(input.id, input.payload);
      }
      return adminApi.banners.create(input.payload);
    },
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
      toast.success(input.mode === 'edit' ? '轮播图已更新' : '轮播图已创建', input.payload.title);
      onClose();
    },
    onError: (error) => {
      setFieldErrors(extractFieldErrors(error));
      setFormError(extractErrorMessage(error, '轮播图保存失败，请检查填写内容后重试'));
    },
  });

  const uploading = uploadMutation.isPending;
  const pending = mutation.isPending;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('请选择图片格式的文件（JPG / PNG / WebP 等）');
      return;
    }
    setFormError('');
    uploadMutation.mutate(file);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    const trimmedImagePath = imagePath.trim();
    const trimmedTargetId = targetId.trim();
    const trimmedSortOrder = sortOrder.trim();

    if (!trimmedTitle) nextErrors.title = '请填写轮播图标题';
    if (!trimmedImagePath) nextErrors.image_path = '请上传轮播图图片';

    let parsedTargetId: number | undefined;
    if (targetType !== 'none') {
      if (!/^\d+$/.test(trimmedTargetId) || Number(trimmedTargetId) <= 0) {
        nextErrors.target_id = '请填写有效的目标记录 ID（正整数）';
      } else {
        parsedTargetId = Number(trimmedTargetId);
      }
    }

    let parsedSortOrder: number | undefined;
    if (trimmedSortOrder !== '') {
      if (!/^\d+$/.test(trimmedSortOrder)) {
        nextErrors.sort_order = '排序值必须为非负整数';
      } else {
        parsedSortOrder = Number(trimmedSortOrder);
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});

    if (editing) {
      mutation.mutate({
        mode: 'edit',
        id: editing.id,
        payload: {
          title: trimmedTitle,
          image_path: trimmedImagePath,
          target_type: targetType,
          target_id: targetType === 'none' ? null : parsedTargetId ?? null,
          ...(parsedSortOrder !== undefined ? { sort_order: parsedSortOrder } : {}),
        },
      });
    } else {
      mutation.mutate({
        mode: 'create',
        payload: {
          title: trimmedTitle,
          image_path: trimmedImagePath,
          target_type: targetType,
          ...(targetType === 'none' ? {} : { target_id: parsedTargetId }),
          ...(parsedSortOrder !== undefined ? { sort_order: parsedSortOrder } : {}),
          is_enabled: isEnabled,
        },
      });
    }
  };

  const safeClose = () => {
    if (!pending && !uploading) onClose();
  };

  const previewSrc = resolveMediaUrl(imageUrl || imagePath);

  return (
    <Modal
      open={open}
      onClose={safeClose}
      dismissible={!pending && !uploading}
      size="lg"
      title={editing ? '编辑首页轮播图' : '新建首页轮播图'}
      description="上传轮播图片并配置点击跳转目标；启用状态与排序可在列表中调整。"
      footer={
        <>
          <Button variant="outline" onClick={safeClose} disabled={pending || uploading}>
            取消
          </Button>
          <Button
            type="submit"
            form="banner-form"
            loading={pending}
            disabled={uploading}
          >
            {editing ? '保存修改' : '创建轮播图'}
          </Button>
        </>
      }
    >
      <form id="banner-form" className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
          >
            {formError}
          </div>
        ) : null}

        <Input
          label="轮播图标题"
          required
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (fieldErrors.title) setFieldErrors((prev) => ({ ...prev, title: '' }));
          }}
          placeholder="请输入轮播图标题"
          maxLength={100}
          error={fieldErrors.title}
          disabled={pending}
        />

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-foreground">
            轮播图片
            <span className="ml-0.5 text-destructive">*</span>
          </span>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-32 w-full max-w-[240px] shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-outline-variant bg-surface-low">
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt="轮播图预览"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-xs text-muted-foreground">
                  <ImageIcon className="h-6 w-6" aria-hidden="true" />
                  暂无图片预览
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <label
                className={`inline-flex h-9 w-fit cursor-pointer items-center justify-center gap-2 rounded-md border border-outline-variant bg-card px-4 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low focus-within:ring-2 focus-within:ring-ring ${
                  uploading || pending ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {uploading ? '正在上传图片…' : imagePath ? '重新上传图片' : '选择图片上传'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleFileChange}
                  disabled={uploading || pending}
                />
              </label>
              <p className="text-xs leading-5 text-muted-foreground">
                图片通过公共媒体上传接口（A-MEDIA-01，usage=banner）上传，支持 JPG / PNG / WebP 等常见图片格式。
              </p>
              {imagePath ? (
                <p className="break-all font-mono text-[11px] text-muted-foreground">
                  存储路径：{imagePath}
                </p>
              ) : null}
              {fieldErrors.image_path ? (
                <p className="text-xs text-destructive" role="alert">
                  {fieldErrors.image_path}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="点击跳转类型"
            required
            value={targetType}
            onChange={(event) => {
              const nextType = event.target.value as BannerTargetType;
              setTargetType(nextType);
              if (nextType === 'none') {
                setTargetId('');
                if (fieldErrors.target_id) {
                  setFieldErrors((prev) => ({ ...prev, target_id: '' }));
                }
              }
            }}
            error={fieldErrors.target_type}
            disabled={pending}
          >
            {BANNER_TARGET_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>

          <Input
            label="目标记录 ID"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            required={targetType !== 'none'}
            value={targetId}
            onChange={(event) => {
              setTargetId(event.target.value);
              if (fieldErrors.target_id) setFieldErrors((prev) => ({ ...prev, target_id: '' }));
            }}
            placeholder={targetType === 'none' ? '不跳转时无需填写' : '请输入目标内容 ID'}
            disabled={pending || targetType === 'none'}
            error={fieldErrors.target_id}
            hint={targetType === 'none' ? '选择不跳转时不需要填写目标记录 ID。' : undefined}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="排序值（选填）"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              if (fieldErrors.sort_order) setFieldErrors((prev) => ({ ...prev, sort_order: '' }));
            }}
            placeholder="数值越小越靠前"
            disabled={pending}
            error={fieldErrors.sort_order}
            hint="留空由系统自动分配；也可在列表中通过上移 / 下移调整完整排序。"
          />

          {editing ? (
            <div className="flex flex-col justify-end gap-1.5 pb-1 text-xs text-muted-foreground">
              <span>当前启用状态</span>
              <div>
                <Badge variant={editing.is_enabled ? 'success' : 'neutral'} size="sm" dot>
                  {editing.is_enabled ? '已启用' : '已停用'}
                </Badge>
              </div>
              <span>如需切换启用状态，请关闭弹窗后在列表中操作。</span>
            </div>
          ) : (
            <label className="inline-flex w-fit cursor-pointer items-center gap-2 self-end pb-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(event) => setIsEnabled(event.target.checked)}
                disabled={pending}
                className="h-4 w-4 rounded border-outline-variant accent-primary"
              />
              创建后立即启用
            </label>
          )}
        </div>
      </form>
    </Modal>
  );
}

/* ==================================================================
 * Announcements aggregate page (web_10)
 * ================================================================== */

type ActiveTab = 'announcements' | 'banners';

interface AnnouncementFilters {
  category: AnnouncementCategory | '';
  status: AnnouncementStatus | '';
  keyword: string;
}

const EMPTY_ANNOUNCEMENT_FILTERS: AnnouncementFilters = {
  category: '',
  status: '',
  keyword: '',
};

interface DeleteTarget {
  kind: 'announcement' | 'banner';
  id: number;
  title: string;
}

type AnnouncementModalState =
  | { mode: 'create' }
  | { mode: 'edit'; item: AnnouncementItem };

type BannerModalState = { mode: 'create' } | { mode: 'edit'; item: BannerItem };

export function AnnouncementsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const canViewAnnouncements = hasPermission('announcement.view');
  const canViewBanners = hasPermission('banner.view');
  const canView = canViewAnnouncements || canViewBanners;

  const canAnnouncementCreate = hasPermission('announcement.create');
  const canAnnouncementUpdate = hasPermission('announcement.update');
  const canAnnouncementStatus = hasPermission('announcement.status');
  const canAnnouncementDelete = hasPermission('announcement.delete');

  const canBannerCreate = hasPermission('banner.create');
  const canBannerUpdate = hasPermission('banner.update');
  const canBannerStatus = hasPermission('banner.status');
  const canBannerSort = hasPermission('banner.sort');
  const canBannerDelete = hasPermission('banner.delete');

  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    canViewAnnouncements ? 'announcements' : 'banners',
  );

  /* ---------------- Announcements list state ---------------- */
  const [annPage, setAnnPage] = useState(1);
  const [annPageSize, setAnnPageSize] = useState(20);
  const [categoryInput, setCategoryInput] = useState<AnnouncementCategory | ''>('');
  const [statusInput, setStatusInput] = useState<AnnouncementStatus | ''>('');
  const [keywordInput, setKeywordInput] = useState('');
  const [annFilters, setAnnFilters] = useState<AnnouncementFilters>(EMPTY_ANNOUNCEMENT_FILTERS);
  const [announcementModal, setAnnouncementModal] = useState<AnnouncementModalState | null>(null);

  /* ---------------- Banner state ---------------- */
  const [bannerModal, setBannerModal] = useState<BannerModalState | null>(null);

  /* ---------------- Shared delete confirmation ---------------- */
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  useEffect(() => {
    if (!canView) return;
    if (activeTab === 'announcements' && !canViewAnnouncements && canViewBanners) {
      setActiveTab('banners');
    } else if (activeTab === 'banners' && !canViewBanners && canViewAnnouncements) {
      setActiveTab('announcements');
    }
  }, [activeTab, canView, canViewAnnouncements, canViewBanners]);

  const annListParams = useMemo<AnnouncementListParams>(() => {
    const next: AnnouncementListParams = { page: annPage, page_size: annPageSize };
    if (annFilters.category) next.category = annFilters.category;
    if (annFilters.status) next.status = annFilters.status;
    if (annFilters.keyword) next.keyword = annFilters.keyword;
    return next;
  }, [annPage, annPageSize, annFilters]);

  const announcementsQuery = useQuery({
    queryKey: ['admin', 'announcements', 'list', annListParams],
    queryFn: () => adminApi.announcements.list(annListParams),
    enabled: canViewAnnouncements && activeTab === 'announcements',
    placeholderData: (previous) => previous,
  });

  const bannersQuery = useQuery({
    queryKey: ['admin', 'banners', 'all'],
    queryFn: fetchAllBanners,
    enabled: canViewBanners && activeTab === 'banners',
  });

  const announcementStatusMutation = useMutation({
    mutationFn: (item: AnnouncementItem) => {
      if (item.status === 'published') {
        return adminApi.announcements.updateStatus(item.id, { status: 'withdrawn' });
      }
      return adminApi.announcements.updateStatus(item.id, {
        status: 'published',
        published_at: new Date().toISOString(),
      });
    },
    onSuccess: (_result, item) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
      toast.success(
        item.status === 'published' ? '公告已撤回' : '公告已发布',
        item.title,
      );
    },
    onError: (error) => {
      toast.error('公告状态更新失败', extractErrorMessage(error, '请稍后重试'));
    },
  });

  const bannerStatusMutation = useMutation({
    mutationFn: (item: BannerItem) =>
      adminApi.banners.updateStatus(item.id, { is_enabled: !item.is_enabled }),
    onSuccess: (_result, item) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
      toast.success(item.is_enabled ? '轮播图已停用' : '轮播图已启用', item.title);
    },
    onError: (error) => {
      toast.error('轮播图状态更新失败', extractErrorMessage(error, '请稍后重试'));
    },
  });

  const bannerSortMutation = useMutation({
    mutationFn: (items: Array<{ id: number; sort_order: number }>) =>
      adminApi.banners.sort({ items }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
      toast.success('轮播图排序已更新');
    },
    onError: (error) => {
      toast.error('轮播图排序更新失败', extractErrorMessage(error, '请稍后重试'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (target: DeleteTarget) =>
      target.kind === 'announcement'
        ? adminApi.announcements.remove(target.id)
        : adminApi.banners.remove(target.id),
    onSuccess: (_result, target) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'banners'] });
      toast.success(target.kind === 'announcement' ? '公告已删除' : '轮播图已删除', target.title);
      setDeleteTarget(null);
    },
    onError: (error) => {
      toast.error('删除失败', extractErrorMessage(error, '请稍后重试'));
    },
  });

  if (!canView) {
    return (
      <ForbiddenState description="当前账号无权访问公告通知或首页轮播图管理，请联系超级管理员开通 announcement.view 或 banner.view 权限。" />
    );
  }

  /* ---------------- Announcement handlers ---------------- */
  const handleAnnouncementSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAnnFilters({
      category: categoryInput,
      status: statusInput,
      keyword: keywordInput.trim(),
    });
    setAnnPage(1);
  };

  const handleAnnouncementReset = () => {
    setCategoryInput('');
    setStatusInput('');
    setKeywordInput('');
    setAnnFilters(EMPTY_ANNOUNCEMENT_FILTERS);
    setAnnPage(1);
  };

  const announcementItems = announcementsQuery.data?.items ?? [];
  const announcementPagination = announcementsQuery.data?.pagination;
  const announcementsRefreshing =
    announcementsQuery.isFetching && !announcementsQuery.isPending;

  /* ---------------- Banner handlers ---------------- */
  const banners = bannersQuery.data ?? [];

  const handleMoveBanner = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= banners.length) return;
    const next = [...banners];
    const moved = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = moved;
    const sortPayload = next.map((banner, position) => ({
      id: banner.id,
      sort_order: position + 1,
    }));
    bannerSortMutation.mutate(sortPayload);
  };

  const bannersRefreshing = bannersQuery.isFetching && !bannersQuery.isPending;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Announcements &amp; Banners · 内容运营
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            公告通知与首页轮播图
          </h2>
          <p className="max-w-2xl text-sm leading-[22px] text-muted-foreground">
            统一维护面向小程序端的公告通知与首页轮播图，支持分类筛选、发布撤回、图片上传与完整排序调整。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === 'announcements' ? (
            <>
              <Button
                variant="outline"
                size="md"
                loading={announcementsRefreshing}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void announcementsQuery.refetch()}
              >
                刷新列表
              </Button>
              {canAnnouncementCreate ? (
                <Button
                  size="md"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => setAnnouncementModal({ mode: 'create' })}
                >
                  新建公告
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <Button
                variant="outline"
                size="md"
                loading={bannersRefreshing}
                leftIcon={<RefreshCw className="h-4 w-4" />}
                onClick={() => void bannersQuery.refetch()}
              >
                刷新列表
              </Button>
              {canBannerCreate ? (
                <Button
                  size="md"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => setBannerModal({ mode: 'create' })}
                >
                  新建轮播图
                </Button>
              ) : null}
            </>
          )}
        </div>
      </section>

      <Card>
        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 pt-4 sm:px-6">
          {canViewAnnouncements ? (
            <button
              type="button"
              onClick={() => setActiveTab('announcements')}
              aria-pressed={activeTab === 'announcements'}
              className={`relative -mb-px inline-flex h-10 items-center gap-2 rounded-t-md border-b-2 px-3 text-sm font-medium transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                activeTab === 'announcements'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              公告通知
              {activeTab === 'announcements' ? (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
            </button>
          ) : null}

          {canViewBanners ? (
            <button
              type="button"
              onClick={() => setActiveTab('banners')}
              aria-pressed={activeTab === 'banners'}
              className={`relative -mb-px inline-flex h-10 items-center gap-2 rounded-t-md border-b-2 px-3 text-sm font-medium transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                activeTab === 'banners'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
              首页轮播图
              {activeTab === 'banners' ? (
                <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              ) : null}
            </button>
          ) : null}
        </div>

        {/* ================= Tab 1: 公告通知 ================= */}
        {activeTab === 'announcements' ? (
          <>
            <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
              <form
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(150px,0.8fr)_minmax(150px,0.8fr)_minmax(220px,1.4fr)_auto]"
                onSubmit={handleAnnouncementSearch}
                noValidate
              >
                <Select
                  label="公告分类"
                  value={categoryInput}
                  onChange={(event) =>
                    setCategoryInput(event.target.value as AnnouncementCategory | '')
                  }
                  containerClassName="justify-end"
                >
                  <option value="">全部分类</option>
                  {ANNOUNCEMENT_CATEGORIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="发布状态"
                  value={statusInput}
                  onChange={(event) =>
                    setStatusInput(event.target.value as AnnouncementStatus | '')
                  }
                  containerClassName="justify-end"
                >
                  <option value="">全部状态</option>
                  {ANNOUNCEMENT_STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </Select>
                <Input
                  label="关键词"
                  value={keywordInput}
                  onChange={(event) => setKeywordInput(event.target.value)}
                  placeholder="公告标题 / 发布人"
                  leftIcon={Search}
                  maxLength={100}
                  containerClassName="justify-end"
                />
                <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-1">
                  <Button type="submit" leftIcon={<Search className="h-4 w-4" />}>
                    查询
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    leftIcon={<RotateCcw className="h-4 w-4" />}
                    onClick={handleAnnouncementReset}
                  >
                    重置
                  </Button>
                </div>
              </form>
            </div>

            {announcementsQuery.isPending ? (
              <div className="p-4 sm:p-6">
                <LoadingState compact title="正在加载公告通知…" description="正在获取公告列表。" />
              </div>
            ) : announcementsQuery.isError ? (
              announcementsQuery.error instanceof ApiError &&
              announcementsQuery.error.isForbidden ? (
                <div className="p-4 sm:p-6">
                  <ForbiddenState description="当前账号无权查看公告通知列表。" />
                </div>
              ) : (
                <div className="p-4 sm:p-6">
                  <ErrorState
                    description={
                      announcementsQuery.error instanceof ApiError
                        ? announcementsQuery.error.message
                        : '公告通知列表加载失败，请稍后重试。'
                    }
                    onRetry={() => void announcementsQuery.refetch()}
                  />
                </div>
              )
            ) : announcementItems.length === 0 ? (
              <div className="p-4 sm:p-6">
                <EmptyState
                  title="暂无符合条件的公告通知"
                  description="可以调整分类、状态或关键词后重新查询，或新建一条公告。"
                  action={
                    <Button variant="outline" size="sm" onClick={handleAnnouncementReset}>
                      清空筛选条件
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                        <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                          公告标题
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium">
                          分类
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium">
                          状态
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium">
                          发布人
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">
                          浏览量
                        </th>
                        <th scope="col" className="px-4 py-3 font-medium">
                          发布时间
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">
                          操作
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/70">
                      {announcementItems.map((item) => {
                        const statusMeta = announcementStatusMeta(item.status);
                        const statusPending =
                          announcementStatusMutation.isPending &&
                          announcementStatusMutation.variables?.id === item.id;
                        return (
                          <tr
                            key={item.id}
                            className="align-top transition-state hover:bg-surface-low/60"
                          >
                            <td className="px-4 py-3.5 sm:px-6">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-foreground">{item.title}</span>
                                {item.is_pinned ? (
                                  <Badge variant="primary" size="sm">
                                    置顶
                                  </Badge>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge variant="outline" size="sm">
                                {announcementCategoryLabel(item.category)}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge variant={statusMeta.variant} size="sm" dot>
                                {statusMeta.label}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-muted-foreground">
                              {item.publisher || '—'}
                            </td>
                            <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-xs text-foreground">
                              {item.view_count}
                            </td>
                            <td className="numeric-tabular px-4 py-3.5 text-xs text-muted-foreground">
                              {formatDateTime(item.published_at)}
                            </td>
                            <td className="px-4 py-3.5 sm:px-6">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {canAnnouncementUpdate ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                    onClick={() =>
                                      setAnnouncementModal({ mode: 'edit', item })
                                    }
                                  >
                                    编辑
                                  </Button>
                                ) : null}
                                {canAnnouncementStatus ? (
                                  <Button
                                    variant={
                                      item.status === 'published' ? 'outline' : 'primary'
                                    }
                                    size="sm"
                                    loading={statusPending}
                                    leftIcon={
                                      item.status === 'published' ? (
                                        <EyeOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      )
                                    }
                                    onClick={() => announcementStatusMutation.mutate(item)}
                                  >
                                    {item.status === 'published' ? '撤回' : '发布'}
                                  </Button>
                                ) : null}
                                {canAnnouncementDelete ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: 'announcement',
                                        id: item.id,
                                        title: item.title,
                                      })
                                    }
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
                    page={announcementPagination.page}
                    pageSize={announcementPagination.page_size}
                    total={announcementPagination.total}
                    totalPages={announcementPagination.total_pages}
                    onChange={setAnnPage}
                    onPageSizeChange={(nextPageSize) => {
                      setAnnPageSize(nextPageSize);
                      setAnnPage(1);
                    }}
                  />
                ) : null}
              </>
            )}
          </>
        ) : null}

        {/* ================= Tab 2: 首页轮播图 ================= */}
        {activeTab === 'banners' ? (
          <>
            {bannersQuery.isPending ? (
              <div className="p-4 sm:p-6">
                <LoadingState
                  compact
                  title="正在加载首页轮播图…"
                  description="正在获取完整轮播图列表及排序。"
                />
              </div>
            ) : bannersQuery.isError ? (
              bannersQuery.error instanceof ApiError && bannersQuery.error.isForbidden ? (
                <div className="p-4 sm:p-6">
                  <ForbiddenState description="当前账号无权查看首页轮播图列表。" />
                </div>
              ) : (
                <div className="p-4 sm:p-6">
                  <ErrorState
                    description={
                      bannersQuery.error instanceof ApiError
                        ? bannersQuery.error.message
                        : '首页轮播图列表加载失败，请稍后重试。'
                    }
                    onRetry={() => void bannersQuery.refetch()}
                  />
                </div>
              )
            ) : banners.length === 0 ? (
              <div className="p-4 sm:p-6">
                <EmptyState
                  title="暂无首页轮播图"
                  description="创建轮播图并上传图片后，可在此调整启用状态与展示顺序。"
                  action={
                    canBannerCreate ? (
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() => setBannerModal({ mode: 'create' })}
                      >
                        新建轮播图
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                      <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                        排序
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        图片
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        标题
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        跳转目标
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        状态
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/70">
                    {banners.map((banner, index) => {
                      const imageSrc = resolveMediaUrl(banner.image_url || banner.image_path);
                      const statusPending =
                        bannerStatusMutation.isPending &&
                        bannerStatusMutation.variables?.id === banner.id;
                      const sortPending = bannerSortMutation.isPending;
                      const targetSummary =
                        banner.target_type === 'none'
                          ? '不跳转'
                          : `${bannerTargetLabel(banner.target_type)}${
                              banner.target_id !== null && banner.target_id !== undefined
                                ? ` #${banner.target_id}`
                                : ''
                            }`;

                      return (
                        <tr
                          key={banner.id}
                          className="align-top transition-state hover:bg-surface-low/60"
                        >
                          <td className="px-4 py-3.5 sm:px-6">
                            <div className="flex flex-col items-start gap-2">
                              <span className="numeric-tabular inline-flex min-w-8 items-center justify-center rounded-md border border-outline-variant bg-surface-low px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                                {banner.sort_order}
                              </span>
                              {canBannerSort ? (
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2"
                                    aria-label="上移轮播图"
                                    disabled={index === 0 || sortPending}
                                    onClick={() => handleMoveBanner(index, -1)}
                                    leftIcon={<ChevronUp className="h-3.5 w-3.5" />}
                                  >
                                    上移
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 px-2"
                                    aria-label="下移轮播图"
                                    disabled={index === banners.length - 1 || sortPending}
                                    onClick={() => handleMoveBanner(index, 1)}
                                    leftIcon={<ChevronDown className="h-3.5 w-3.5" />}
                                  >
                                    下移
                                  </Button>
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex h-16 w-28 items-center justify-center overflow-hidden rounded-md border border-outline-variant bg-surface-low">
                              {imageSrc ? (
                                <img
                                  src={imageSrc}
                                  alt={banner.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <ImageIcon
                                  className="h-5 w-5 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-medium text-foreground">{banner.title}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-col gap-1 text-xs">
                              <span className="text-foreground">{targetSummary}</span>
                              {banner.target_summary ? (
                                <span className="max-w-[240px] whitespace-normal break-words text-muted-foreground">
                                  {banner.target_summary}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <Badge
                              variant={banner.is_enabled ? 'success' : 'neutral'}
                              size="sm"
                              dot
                            >
                              {banner.is_enabled ? '已启用' : '已停用'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3.5 sm:px-6">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {canBannerUpdate ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => setBannerModal({ mode: 'edit', item: banner })}
                                >
                                  编辑
                                </Button>
                              ) : null}
                              {canBannerStatus ? (
                                <Button
                                  variant={banner.is_enabled ? 'outline' : 'primary'}
                                  size="sm"
                                  loading={statusPending}
                                  leftIcon={
                                    banner.is_enabled ? (
                                      <EyeOff className="h-3.5 w-3.5" />
                                    ) : (
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    )
                                  }
                                  onClick={() => bannerStatusMutation.mutate(banner)}
                                >
                                  {banner.is_enabled ? '停用' : '启用'}
                                </Button>
                              ) : null}
                              {canBannerDelete ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                  onClick={() =>
                                    setDeleteTarget({
                                      kind: 'banner',
                                      id: banner.id,
                                      title: banner.title,
                                    })
                                  }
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
            )}

            <p className="border-t border-outline-variant px-4 py-3 text-[11px] leading-4 text-muted-foreground sm:px-6">
              说明：轮播图按 sort_order 升序展示；上移 / 下移会基于全部轮播图重新生成完整排序（A-BAN-05），确保顺序连续一致。
            </p>
          </>
        ) : null}
      </Card>

      {/* Announcement create / edit modal */}
      <AnnouncementFormModal
        open={Boolean(announcementModal)}
        editing={announcementModal?.mode === 'edit' ? announcementModal.item : null}
        onClose={() => setAnnouncementModal(null)}
      />

      {/* Banner create / edit modal */}
      <BannerFormModal
        open={Boolean(bannerModal)}
        editing={bannerModal?.mode === 'edit' ? bannerModal.item : null}
        onClose={() => setBannerModal(null)}
      />

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        dismissible={!deleteMutation.isPending}
        size="sm"
        title="确认删除"
        description={
          deleteTarget
            ? `确定要删除${deleteTarget.kind === 'announcement' ? '公告通知' : '首页轮播图'}“${deleteTarget.title}”吗？该操作不可恢复。`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (deleteTarget) deleteMutation.mutate(deleteTarget);
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-muted-foreground">
          {deleteTarget?.kind === 'announcement'
            ? '删除后该公告将不再展示于小程序端，相关操作记录会写入审计日志。'
            : '删除后该轮播图将从首页轮播中移除，相关操作记录会写入审计日志。'}
        </p>
      </Modal>
    </div>
  );
}

export default AnnouncementsPage;
