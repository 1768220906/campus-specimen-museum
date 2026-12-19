import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  ImagePlus,
  MapPin,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type ActivityCategory,
  type ActivityPublishStatus,
  type CreateActivityPayload,
  type UpdateActivityPayload,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import { resolveMediaUrl } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import {
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';

interface ActivityFormState {
  title: string;
  category: ActivityCategory;
  cover_image_path: string;
  cover_preview_url: string;
  intro: string;
  notice: string;
  location: string;
  speaker: string;
  registration_start_at: string;
  registration_end_at: string;
  start_at: string;
  end_at: string;
  capacity: string;
  requires_review: boolean;
  publish_status: ActivityPublishStatus;
}

const EMPTY_FORM: ActivityFormState = {
  title: '',
  category: 'lecture',
  cover_image_path: '',
  cover_preview_url: '',
  intro: '',
  notice: '',
  location: '',
  speaker: '',
  registration_start_at: '',
  registration_end_at: '',
  start_at: '',
  end_at: '',
  capacity: '30',
  requires_review: false,
  publish_status: 'draft',
};

const CATEGORY_OPTIONS: Array<{ value: ActivityCategory; label: string }> = [
  { value: 'specimen_making', label: '标本制作' },
  { value: 'lecture', label: '科普讲座' },
  { value: 'campus_tour', label: '校园参观' },
  { value: 'other', label: '其他' },
];

const PUBLISH_STATUS_META: Record<
  ActivityPublishStatus,
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: '草稿', variant: 'warning' },
  published: { label: '已发布', variant: 'success' },
  offline: { label: '已下线', variant: 'neutral' },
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

function toDateTimeInput(value?: string | null): string {
  if (!value) {
    return '';
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  const plain = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (plain && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    return `${plain[1]}T${plain[2]}`;
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function toApiDateTime(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace('T', ' ')}:00`;
  }
  return trimmed;
}

export function ActivityFormPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const { id } = useParams<{ id: string }>();

  const isEdit = Boolean(id);
  const parsedId = id ? Number(id) : null;
  const activityId =
    parsedId !== null && Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null;
  const invalidId = isEdit && activityId === null;

  const [form, setForm] = useState<ActivityFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedIdRef = useRef<number | null>(null);

  const canSubmit = hasPermission(isEdit ? 'activity.update' : 'activity.create');

  const detailQuery = useQuery({
    queryKey: ['admin', 'activities', 'detail', activityId],
    queryFn: () => adminApi.activities.get(activityId as number),
    enabled: isEdit && activityId !== null,
  });

  useEffect(() => {
    const detail = detailQuery.data;
    if (!detail) {
      return;
    }
    if (hydratedIdRef.current === detail.id) {
      return;
    }
    hydratedIdRef.current = detail.id;
    setForm({
      title: detail.title ?? '',
      category: detail.category ?? 'other',
      cover_image_path: detail.cover_image_path ?? '',
      cover_preview_url: detail.cover_image_url ?? '',
      intro: detail.intro ?? '',
      notice: detail.notice ?? '',
      location: detail.location ?? '',
      speaker: detail.speaker ?? '',
      registration_start_at: toDateTimeInput(detail.registration_start_at),
      registration_end_at: toDateTimeInput(detail.registration_end_at),
      start_at: toDateTimeInput(detail.start_at),
      end_at: toDateTimeInput(detail.end_at),
      capacity: String(detail.capacity ?? ''),
      requires_review: Boolean(detail.requires_review),
      publish_status: detail.publish_status ?? 'draft',
    });
  }, [detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const basePayload = {
        title: form.title.trim(),
        category: form.category,
        start_at: toApiDateTime(form.start_at),
        end_at: toApiDateTime(form.end_at),
        location: form.location.trim(),
        registration_start_at: toApiDateTime(form.registration_start_at),
        registration_end_at: toApiDateTime(form.registration_end_at),
        capacity: Number(form.capacity),
        cover_image_path: form.cover_image_path.trim(),
        intro: form.intro.trim(),
        notice: form.notice.trim(),
        requires_review: form.requires_review,
        speaker: form.speaker.trim(),
      };

      if (isEdit && activityId !== null) {
        const payload: UpdateActivityPayload = basePayload;
        const result = await adminApi.activities.update(activityId, payload);
        return { mode: 'edit' as const, result };
      }

      const payload: CreateActivityPayload = {
        ...basePayload,
        publish_status: form.publish_status,
      };
      const result = await adminApi.activities.create(payload);
      return { mode: 'create' as const, result };
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'activities'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      if (data.mode === 'create') {
        toast.success('科普活动已创建');
        navigate('/content');
      } else {
        toast.success('科普活动已保存');
        void queryClient.invalidateQueries({
          queryKey: ['admin', 'activities', 'detail', activityId],
        });
      }
    },
    onError: (error) => {
      setFieldErrors((prev) => ({ ...prev, ...mapApiFieldErrors(error) }));
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      adminApi.media.uploadImage(file, 'activity_cover', (progressEvent) => {
        if (progressEvent.total) {
          setUploadProgress(
            Math.round((progressEvent.loaded / progressEvent.total) * 100),
          );
        }
      }),
    onSuccess: (result) => {
      setForm((prev) => ({
        ...prev,
        cover_image_path: result.image_path,
        cover_preview_url: result.image_url,
      }));
      setFieldErrors((prev) => {
        if (!('cover_image_path' in prev)) return prev;
        const next = { ...prev };
        delete next.cover_image_path;
        return next;
      });
      toast.success('封面图片上传成功');
    },
    onError: (error) => {
      toast.error('封面图片上传失败', getApiErrorMessage(error));
    },
    onSettled: () => {
      setUploadProgress(null);
    },
  });

  const updateField = <K extends keyof ActivityFormState>(
    key: K,
    value: ActivityFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!(key in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      toast.warning('仅支持上传图片文件', `「${file.name}」不是受支持的图片格式。`);
      return;
    }
    uploadMutation.mutate(file);
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.title.trim()) {
      errors.title = '请输入活动标题';
    }
    if (!form.category) {
      errors.category = '请选择活动分类';
    }
    if (!form.location.trim()) {
      errors.location = '请输入活动地点';
    }
    if (!form.start_at) {
      errors.start_at = '请选择活动开始时间';
    }
    if (!form.end_at) {
      errors.end_at = '请选择活动结束时间';
    }
    if (!form.registration_start_at) {
      errors.registration_start_at = '请选择报名开始时间';
    }
    if (!form.registration_end_at) {
      errors.registration_end_at = '请选择报名结束时间';
    }
    if (
      form.start_at &&
      form.end_at &&
      new Date(form.start_at).getTime() >= new Date(form.end_at).getTime()
    ) {
      errors.end_at = '活动结束时间需晚于开始时间';
    }
    if (
      form.registration_start_at &&
      form.registration_end_at &&
      new Date(form.registration_start_at).getTime() >=
        new Date(form.registration_end_at).getTime()
    ) {
      errors.registration_end_at = '报名结束时间需晚于报名开始时间';
    }
    const capacity = Number(form.capacity);
    if (
      form.capacity.trim() === '' ||
      !Number.isInteger(capacity) ||
      capacity <= 0
    ) {
      errors.capacity = '活动容量需为正整数';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateForm()) {
      toast.warning('请先完善必填项', '请检查活动标题、时间、地点与容量等必填信息。');
      return;
    }
    saveMutation.mutate();
  };

  const backLink = (
    <Link
      to="/content"
      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-foreground"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      返回科普内容管理
    </Link>
  );

  if (invalidId) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <ErrorState
          title="活动参数无效"
          description="当前活动编号无效，请返回科普内容管理重新选择。"
          action={
            <Link
              to="/content"
              className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-card transition-state hover:bg-primary-hover"
            >
              返回科普内容管理
            </Link>
          }
        />
      </div>
    );
  }

  if (!canSubmit) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <ForbiddenState
          description={
            isEdit
              ? '当前账号无权编辑科普活动，请联系超级管理员开通 activity.update 权限。'
              : '当前账号无权发布科普活动，请联系超级管理员开通 activity.create 权限。'
          }
        />
      </div>
    );
  }

  if (isEdit && detailQuery.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <LoadingState
          title="正在加载活动详情…"
          description="正在获取科普活动内容、时间与报名设置。"
        />
      </div>
    );
  }

  if (isEdit && detailQuery.isError) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        {detailQuery.error instanceof ApiError && detailQuery.error.isForbidden ? (
          <ForbiddenState description="当前账号无权查看该科普活动详情。" />
        ) : (
          <ErrorState
            description={getApiErrorMessage(detailQuery.error, '活动详情加载失败，请稍后重试。')}
            onRetry={() => void detailQuery.refetch()}
          />
        )}
      </div>
    );
  }

  const detail = detailQuery.data;
  const coverPreview = form.cover_preview_url
    ? resolveMediaUrl(form.cover_preview_url)
    : resolveMediaUrl(form.cover_image_path);
  const statusMeta = detail
    ? PUBLISH_STATUS_META[detail.publish_status] ?? {
        label: detail.publish_status,
        variant: 'neutral' as BadgeVariant,
      }
    : null;

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      {/* Heading */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            {isEdit ? 'Edit Activity · 编辑活动' : 'New Activity · 发布活动'}
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            {isEdit ? detail?.title || '编辑科普活动' : '发布科普活动'}
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            {isEdit
              ? '编辑活动内容、举办时间、报名时间、容量与报名审核设置。'
              : '填写科普活动基础信息、时间地点与报名规则，创建后即可在小程序端展示。'}
          </p>
        </div>
        {isEdit && detail && statusMeta ? (
          <Badge variant={statusMeta.variant} dot>
            {statusMeta.label}
          </Badge>
        ) : null}
      </section>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        {/* Basic info */}
        <Card>
          <CardHeader>
            <CardTitle>基础信息</CardTitle>
            <CardDescription>活动标题、分类、主讲人、地点与封面图片。</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
            <Input
              label="活动标题"
              required
              value={form.title}
              placeholder="请输入科普活动标题"
              error={fieldErrors.title}
              onChange={(event) => updateField('title', event.target.value)}
              containerClassName="md:col-span-2"
            />
            <Select
              label="活动分类"
              required
              value={form.category}
              error={fieldErrors.category}
              onChange={(event) =>
                updateField('category', event.target.value as ActivityCategory)
              }
            >
              {CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            {isEdit ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-foreground">发布状态</span>
                <div className="flex h-10 items-center rounded-md border border-outline-variant bg-surface-container px-3 text-sm text-muted-foreground">
                  {detail?.publish_status
                    ? PUBLISH_STATUS_META[detail.publish_status]?.label ?? detail.publish_status
                    : '—'}
                </div>
                <p className="text-xs text-muted-foreground">
                  发布状态请在科普内容列表通过发布 / 下线按钮切换
                </p>
              </div>
            ) : (
              <Select
                label="发布状态"
                value={form.publish_status}
                error={fieldErrors.publish_status}
                hint="草稿仅后台可见，发布后在小程序端展示"
                onChange={(event) =>
                  updateField(
                    'publish_status',
                    event.target.value as ActivityPublishStatus,
                  )
                }
              >
                <option value="draft">草稿</option>
                <option value="published">已发布</option>
                <option value="offline">已下线</option>
              </Select>
            )}
            <Input
              label="活动地点"
              required
              value={form.location}
              placeholder="例如 标本馆一楼科普教室"
              error={fieldErrors.location}
              onChange={(event) => updateField('location', event.target.value)}
            />
            <Input
              label="主讲人"
              value={form.speaker}
              placeholder="例如 张老师 / 李教授"
              error={fieldErrors.speaker}
              onChange={(event) => updateField('speaker', event.target.value)}
            />

            {/* Cover upload */}
            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="text-xs font-medium text-foreground">活动封面</span>
              <div className="flex flex-col gap-4 rounded-md border border-outline-variant bg-surface-low/70 p-4 sm:flex-row sm:items-center">
                <div className="relative aspect-[16/9] w-full max-w-[280px] shrink-0 overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                  {coverPreview ? (
                    <img
                      src={coverPreview}
                      alt="活动封面预览"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-outline">
                      <ImagePlus className="h-6 w-6" aria-hidden="true" />
                      <span className="text-xs">暂无封面图片</span>
                    </span>
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="text-xs leading-[18px] text-muted-foreground">
                    支持 JPG、PNG、WebP 等图片格式，建议使用 16:9 横图作为活动封面。
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      loading={uploadMutation.isPending}
                      leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {coverPreview ? '更换封面' : '上传封面'}
                    </Button>
                    {coverPreview ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:bg-destructive-container"
                        disabled={uploadMutation.isPending}
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={() => {
                          updateField('cover_image_path', '');
                          updateField('cover_preview_url', '');
                        }}
                      >
                        移除封面
                      </Button>
                    ) : null}
                    {uploadMutation.isPending ? (
                      <span className="numeric-tabular text-xs text-muted-foreground">
                        上传中{uploadProgress !== null ? ` ${uploadProgress}%` : '…'}
                      </span>
                    ) : null}
                  </div>
                  {fieldErrors.cover_image_path ? (
                    <p className="text-xs text-destructive" role="alert">
                      {fieldErrors.cover_image_path}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Time & registration */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
              时间与报名设置
            </CardTitle>
            <CardDescription>设置活动举办时间、报名起止时间、容量与报名审核方式。</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
            <Input
              label="报名开始时间"
              required
              type="datetime-local"
              value={form.registration_start_at}
              error={fieldErrors.registration_start_at}
              onChange={(event) =>
                updateField('registration_start_at', event.target.value)
              }
            />
            <Input
              label="报名结束时间"
              required
              type="datetime-local"
              value={form.registration_end_at}
              error={fieldErrors.registration_end_at}
              onChange={(event) =>
                updateField('registration_end_at', event.target.value)
              }
            />
            <Input
              label="活动开始时间"
              required
              type="datetime-local"
              value={form.start_at}
              error={fieldErrors.start_at}
              onChange={(event) => updateField('start_at', event.target.value)}
            />
            <Input
              label="活动结束时间"
              required
              type="datetime-local"
              value={form.end_at}
              error={fieldErrors.end_at}
              onChange={(event) => updateField('end_at', event.target.value)}
            />
            <Input
              label="活动容量"
              required
              type="number"
              min={1}
              step={1}
              value={form.capacity}
              hint="可接受报名的总人数上限"
              error={fieldErrors.capacity}
              onChange={(event) => updateField('capacity', event.target.value)}
            />
            <label className="flex items-start gap-2.5 self-start rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 md:mt-6">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
                checked={form.requires_review}
                onChange={(event) =>
                  updateField('requires_review', event.target.checked)
                }
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">报名需审核</span>
                <span className="text-xs leading-[18px] text-muted-foreground">
                  开启后用户报名需管理员审核通过才占用名额。
                </span>
              </span>
            </label>
          </CardContent>
        </Card>

        {/* Content */}
        <Card>
          <CardHeader>
            <CardTitle>活动详情</CardTitle>
            <CardDescription>活动介绍与报名须知，将在小程序活动详情页展示。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-4">
            <Textarea
              label="活动介绍"
              rows={4}
              value={form.intro}
              placeholder="介绍活动主题、内容亮点与参与收获"
              error={fieldErrors.intro}
              onChange={(event) => updateField('intro', event.target.value)}
            />
            <Textarea
              label="报名须知 / 活动提示"
              rows={4}
              value={form.notice}
              placeholder="例如集合地点、注意事项、需携带物品等"
              error={fieldErrors.notice}
              onChange={(event) => updateField('notice', event.target.value)}
            />
          </CardContent>
        </Card>

        {/* Extra read-only overview on edit */}
        {isEdit && detail ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                报名概览
              </CardTitle>
              <CardDescription>只读展示当前活动名额占用情况，报名名单与审核请前往报名名单页处理。</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 pt-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-low/70 p-3.5">
                  <span className="text-[11px] font-medium leading-4 text-muted-foreground">
                    活动容量
                  </span>
                  <span className="numeric-tabular font-mono text-2xl font-semibold leading-8 text-foreground">
                    {detail.capacity}
                  </span>
                </div>
                <div className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-low/70 p-3.5">
                  <span className="text-[11px] font-medium leading-4 text-muted-foreground">
                    已占用名额
                  </span>
                  <span className="numeric-tabular font-mono text-2xl font-semibold leading-8 text-primary">
                    {detail.occupied_count}
                  </span>
                </div>
                <div className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-low/70 p-3.5">
                  <span className="text-[11px] font-medium leading-4 text-muted-foreground">
                    剩余名额
                  </span>
                  <span className="numeric-tabular font-mono text-2xl font-semibold leading-8 text-success">
                    {detail.remaining_count}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {detail.location || '未填写活动地点'}
                </span>
                <Link
                  to={`/content/activities/${detail.id}/registrations`}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  查看报名名单
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {/* Submit bar */}
        <div className="flex flex-wrap items-center justify-end gap-3 rounded-lg border border-outline-variant bg-card px-4 py-3 shadow-card">
          <Link
            to="/content"
            className="inline-flex h-9 items-center justify-center rounded-md border border-outline-variant bg-card px-4 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low"
          >
            取消
          </Link>
          <Button
            type="submit"
            loading={saveMutation.isPending}
            leftIcon={<Save className="h-4 w-4" />}
          >
            {isEdit ? '保存修改' : '发布活动'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default ActivityFormPage;
