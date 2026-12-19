import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Boxes,
  ImagePlus,
  Images,
  Save,
  Star,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type CreateSpecimenPayload,
  type DisplayStatus,
  type SpecimenImage,
  type UpdateSpecimenPayload,
} from '../services/adminApi';
import {
  ApiError,
  getApiErrorMessage,
  getApiFieldErrors,
} from '../lib/http';
import { cn, formatNumber, resolveMediaUrl } from '../lib/utils';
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
import { Modal } from '../components/ui/Modal';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';

interface FormState {
  specimen_code: string;
  name: string;
  scientific_name: string;
  aliases: string;
  category_id: string;
  allow_borrow: boolean;
  display_status: DisplayStatus;
  collection_location: string;
  collection_date: string;
  collector: string;
  specimen_source: string;
  preservation_method: string;
  storage_location: string;
  morphology: string;
  science_value: string;
  popular_intro: string;
}

const EMPTY_FORM: FormState = {
  specimen_code: '',
  name: '',
  scientific_name: '',
  aliases: '',
  category_id: '',
  allow_borrow: true,
  display_status: 'draft',
  collection_location: '',
  collection_date: '',
  collector: '',
  specimen_source: '',
  preservation_method: '',
  storage_location: '',
  morphology: '',
  science_value: '',
  popular_intro: '',
};

const DISPLAY_STATUS_META: Record<DisplayStatus, { label: string; variant: BadgeVariant }> = {
  published: { label: '已发布', variant: 'success' },
  draft: { label: '草稿', variant: 'warning' },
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

export function SpecimenFormPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const { id } = useParams<{ id: string }>();

  const isEdit = Boolean(id);
  const parsedId = id ? Number(id) : null;
  const specimenId =
    parsedId !== null && Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null;
  const invalidId = isEdit && specimenId === null;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [deleteImage, setDeleteImage] = useState<SpecimenImage | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedIdRef = useRef<number | null>(null);

  const canSubmit = hasPermission(isEdit ? 'specimen.update' : 'specimen.create');
  const canManageImages = hasPermission('specimen.update');

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'specimen-categories', 'options'],
    queryFn: () => adminApi.specimenCategories.list({ page: 1, page_size: 100 }),
    staleTime: 60_000,
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'specimens', 'detail', specimenId],
    queryFn: () => adminApi.specimens.get(specimenId as number),
    enabled: isEdit && specimenId !== null,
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
      specimen_code: detail.specimen_code ?? '',
      name: detail.name ?? '',
      scientific_name: detail.scientific_name ?? '',
      aliases: detail.aliases ?? '',
      category_id: detail.category_id ? String(detail.category_id) : '',
      allow_borrow: Boolean(detail.allow_borrow),
      display_status: detail.display_status,
      collection_location: detail.collection_location ?? '',
      collection_date: detail.collection_date
        ? detail.collection_date.slice(0, 10)
        : '',
      collector: detail.collector ?? '',
      specimen_source: detail.specimen_source ?? '',
      preservation_method: detail.preservation_method ?? '',
      storage_location: detail.storage_location ?? '',
      morphology: detail.morphology ?? '',
      science_value: detail.science_value ?? '',
      popular_intro: detail.popular_intro ?? '',
    });
  }, [detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const basePayload = {
        category_id: Number(form.category_id),
        name: form.name.trim(),
        scientific_name: form.scientific_name.trim(),
        aliases: form.aliases.trim(),
        collection_location: form.collection_location.trim(),
        collection_date: form.collection_date.trim(),
        collector: form.collector.trim(),
        specimen_source: form.specimen_source.trim(),
        morphology: form.morphology.trim(),
        science_value: form.science_value.trim(),
        popular_intro: form.popular_intro.trim(),
        preservation_method: form.preservation_method.trim(),
        storage_location: form.storage_location.trim(),
        allow_borrow: form.allow_borrow,
      };

      if (isEdit && specimenId !== null) {
        const payload: UpdateSpecimenPayload = basePayload;
        const result = await adminApi.specimens.update(specimenId, payload);
        return { mode: 'edit' as const, result };
      }

      const payload: CreateSpecimenPayload = {
        ...basePayload,
        specimen_code: form.specimen_code.trim(),
        display_status: form.display_status,
      };
      const result = await adminApi.specimens.create(payload);
      return { mode: 'create' as const, result };
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      if (data.mode === 'create') {
        toast.success('标本已创建', '可继续上传标本图片并维护库存信息。');
        navigate(`/specimens/${data.result.id}/edit`);
      } else {
        toast.success('标本信息已保存');
        void queryClient.invalidateQueries({
          queryKey: ['admin', 'specimens', 'detail', specimenId],
        });
      }
    },
    onError: (error) => {
      setFieldErrors((prev) => ({ ...prev, ...mapApiFieldErrors(error) }));
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (files: File[]) =>
      adminApi.specimens.uploadImages(
        specimenId as number,
        files,
        (progressEvent) => {
          if (progressEvent.total) {
            setUploadProgress(
              Math.round((progressEvent.loaded / progressEvent.total) * 100),
            );
          }
        },
      ),
    onSuccess: (result) => {
      toast.success('图片上传成功', `该标本当前共 ${result.images.length} 张图片。`);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
    },
    onError: (error) => {
      toast.error('图片上传失败', getApiErrorMessage(error));
    },
    onSettled: () => {
      setUploadProgress(null);
    },
  });

  const orderMutation = useMutation({
    mutationFn: (images: Array<{ id: number; sort_order: number; is_cover: boolean }>) =>
      adminApi.specimens.updateImagesOrder(specimenId as number, { images }),
    onSuccess: () => {
      toast.success('图片排序已更新');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
    },
    onError: (error) => {
      toast.error('图片排序更新失败', getApiErrorMessage(error));
    },
  });

  const removeImageMutation = useMutation({
    mutationFn: (imageId: number) =>
      adminApi.specimens.removeImage(specimenId as number, imageId),
    onSuccess: () => {
      toast.success('图片已删除');
      setDeleteImage(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
    },
    onError: (error) => {
      toast.error('图片删除失败', getApiErrorMessage(error));
    },
  });

  const detail = detailQuery.data;
  const images = useMemo(
    () =>
      [...(detail?.images ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    [detail?.images],
  );

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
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

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!isEdit && !form.specimen_code.trim()) {
      errors.specimen_code = '请输入标本编码';
    }
    if (!form.name.trim()) {
      errors.name = '请输入标本名称';
    }
    if (!form.category_id) {
      errors.category_id = '请选择标本分类';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateForm()) {
      toast.warning('请先完善必填项', '标本编码、标本名称与标本分类为必填项。');
      return;
    }
    saveMutation.mutate();
  };

  const applyImageOrder = (nextImages: SpecimenImage[], coverId?: number) => {
    const payload = nextImages.map((image, index) => ({
      id: image.id,
      sort_order: index + 1,
      is_cover: coverId !== undefined ? image.id === coverId : image.is_cover,
    }));
    orderMutation.mutate(payload);
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) {
      return;
    }
    const next = [...images];
    const current = next[index];
    next[index] = next[targetIndex];
    next[targetIndex] = current;
    applyImageOrder(next);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0 || specimenId === null) {
      return;
    }
    const invalidFile = files.find((file) => !file.type.startsWith('image/'));
    if (invalidFile) {
      toast.warning('仅支持上传图片文件', `「${invalidFile.name}」不是受支持的图片格式。`);
      return;
    }
    uploadMutation.mutate(files);
  };

  const backLink = (
    <Link
      to="/specimens"
      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-foreground"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      返回标本列表
    </Link>
  );

  if (invalidId) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <ErrorState
          title="标本参数无效"
          description="当前标本编号无效，请返回标本列表重新选择。"
          action={
            <Link
              to="/specimens"
              className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-card transition-state hover:bg-primary-hover"
            >
              返回标本列表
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
              ? '当前账号无权编辑标本，请联系超级管理员开通 specimen.update 权限。'
              : '当前账号无权录入新标本，请联系超级管理员开通 specimen.create 权限。'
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
          title="正在加载标本详情…"
          description="正在获取标本档案与图片信息。"
        />
      </div>
    );
  }

  if (isEdit && detailQuery.isError) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        {detailQuery.error instanceof ApiError && detailQuery.error.isForbidden ? (
          <ForbiddenState description="当前账号无权查看该标本详情。" />
        ) : (
          <ErrorState
            description={getApiErrorMessage(detailQuery.error, '标本详情加载失败，请稍后重试。')}
            onRetry={() => void detailQuery.refetch()}
          />
        )}
      </div>
    );
  }

  const statusMeta = detail
    ? DISPLAY_STATUS_META[detail.display_status] ?? {
        label: detail.display_status_label ?? detail.display_status,
        variant: 'neutral' as BadgeVariant,
      }
    : null;

  const categories = categoriesQuery.data?.items ?? [];

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      {/* Heading */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            {isEdit ? 'Edit Specimen · 编辑标本' : 'New Specimen · 录入标本'}
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            {isEdit ? detail?.name || '编辑标本' : '录入新标本'}
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            {isEdit
              ? `标本编码 ${detail?.specimen_code ?? '—'} · 维护基础档案、采集信息与科普描述`
              : '填写标本基础档案、采集信息与科普描述，创建后可上传图片并办理入库。'}
          </p>
        </div>
        {isEdit && detail && statusMeta ? (
          <Badge variant={statusMeta.variant} dot>
            {detail.display_status_label ?? statusMeta.label}
          </Badge>
        ) : null}
      </section>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        {/* Basic info */}
        <Card>
          <CardHeader>
            <CardTitle>基础信息</CardTitle>
            <CardDescription>
              标本识别信息、所属分类、展示状态与借用属性。
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
            <Input
              label="标本编码"
              required={!isEdit}
              value={form.specimen_code}
              readOnly={isEdit}
              disabled={isEdit}
              placeholder="例如 CSM-2026-0001"
              hint={isEdit ? '标本编码创建后不可修改' : '请使用馆内唯一标本编码'}
              error={fieldErrors.specimen_code}
              onChange={(event) => updateField('specimen_code', event.target.value)}
            />
            <Input
              label="标本名称"
              required
              value={form.name}
              placeholder="请输入标本中文名称"
              error={fieldErrors.name}
              onChange={(event) => updateField('name', event.target.value)}
            />
            <Input
              label="拉丁学名"
              value={form.scientific_name}
              placeholder="例如 Panthera tigris"
              error={fieldErrors.scientific_name}
              onChange={(event) => updateField('scientific_name', event.target.value)}
            />
            <Input
              label="别名"
              value={form.aliases}
              placeholder="多个别名可用逗号分隔"
              error={fieldErrors.aliases}
              onChange={(event) => updateField('aliases', event.target.value)}
            />
            <Select
              label="标本分类"
              required
              value={form.category_id}
              error={
                fieldErrors.category_id ??
                (categoriesQuery.isError ? '标本分类加载失败，请刷新重试' : undefined)
              }
              onChange={(event) => updateField('category_id', event.target.value)}
            >
              <option value="">请选择标本分类</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.is_enabled ? '' : '（已停用）'}
                </option>
              ))}
            </Select>
            {!isEdit ? (
              <Select
                label="展示状态"
                value={form.display_status}
                error={fieldErrors.display_status}
                hint="草稿仅后台可见，发布后在小程序端展示"
                onChange={(event) =>
                  updateField('display_status', event.target.value as DisplayStatus)
                }
              >
                <option value="draft">草稿</option>
                <option value="published">已发布</option>
                <option value="offline">已下线</option>
              </Select>
            ) : (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-foreground">展示状态</span>
                <div className="flex h-10 items-center rounded-md border border-outline-variant bg-surface-container px-3 text-sm text-muted-foreground">
                  {detail?.display_status_label ??
                    (detail ? DISPLAY_STATUS_META[detail.display_status]?.label : '—')}
                </div>
                <p className="text-xs text-muted-foreground">
                  展示状态请在标本列表通过发布 / 下线按钮切换
                </p>
              </div>
            )}
            <label className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 md:col-span-2">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
                checked={form.allow_borrow}
                onChange={(event) => updateField('allow_borrow', event.target.checked)}
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">允许借用</span>
                <span className="text-xs leading-[18px] text-muted-foreground">
                  开启后小程序端用户可发起该标本的借用申请，实际借出仍受可借库存限制。
                </span>
              </span>
            </label>
          </CardContent>
        </Card>

        {/* Collection & archive */}
        <Card>
          <CardHeader>
            <CardTitle>采集与馆藏信息</CardTitle>
            <CardDescription>采集地点、时间、来源与保存方式等档案信息。</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
            <Input
              label="采集地点"
              value={form.collection_location}
              placeholder="请输入采集地点"
              error={fieldErrors.collection_location}
              onChange={(event) => updateField('collection_location', event.target.value)}
            />
            <Input
              label="采集日期"
              type="date"
              value={form.collection_date}
              error={fieldErrors.collection_date}
              onChange={(event) => updateField('collection_date', event.target.value)}
            />
            <Input
              label="采集人"
              value={form.collector}
              placeholder="请输入采集人姓名"
              error={fieldErrors.collector}
              onChange={(event) => updateField('collector', event.target.value)}
            />
            <Input
              label="标本来源"
              value={form.specimen_source}
              placeholder="例如野外采集、捐赠、交换"
              error={fieldErrors.specimen_source}
              onChange={(event) => updateField('specimen_source', event.target.value)}
            />
            <Input
              label="保存方式"
              value={form.preservation_method}
              placeholder="例如剥制标本、浸制标本、针插标本"
              error={fieldErrors.preservation_method}
              onChange={(event) => updateField('preservation_method', event.target.value)}
            />
            <Input
              label="存放位置"
              value={form.storage_location}
              placeholder="例如 A 区 3 号柜 2 层"
              error={fieldErrors.storage_location}
              onChange={(event) => updateField('storage_location', event.target.value)}
            />
          </CardContent>
        </Card>

        {/* Description */}
        <Card>
          <CardHeader>
            <CardTitle>描述信息</CardTitle>
            <CardDescription>形态特征、科学价值与面向公众的科普介绍。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-4">
            <Textarea
              label="形态特征"
              rows={3}
              value={form.morphology}
              placeholder="描述标本的形态、尺寸、颜色等特征"
              error={fieldErrors.morphology}
              onChange={(event) => updateField('morphology', event.target.value)}
            />
            <Textarea
              label="科学价值"
              rows={3}
              value={form.science_value}
              placeholder="描述标本的分类学、生态学或科研价值"
              error={fieldErrors.science_value}
              onChange={(event) => updateField('science_value', event.target.value)}
            />
            <Textarea
              label="科普介绍"
              rows={4}
              value={form.popular_intro}
              placeholder="面向小程序访客的科普解说内容"
              error={fieldErrors.popular_intro}
              onChange={(event) => updateField('popular_intro', event.target.value)}
            />
          </CardContent>
        </Card>

        {/* Submit bar */}
        <div className="flex flex-wrap items-center justify-end gap-3 rounded-lg border border-outline-variant bg-card px-4 py-3 shadow-card">
          <Link
            to="/specimens"
            className="inline-flex h-9 items-center justify-center rounded-md border border-outline-variant bg-card px-4 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low"
          >
            取消
          </Link>
          <Button
            type="submit"
            loading={saveMutation.isPending}
            leftIcon={<Save className="h-4 w-4" />}
          >
            {isEdit ? '保存修改' : '创建标本'}
          </Button>
        </div>
      </form>

      {/* Edit-only sections */}
      {isEdit && detail ? (
        <>
          {/* Inventory summary (read-only) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Boxes className="h-4 w-4 text-primary" aria-hidden="true" />
                库存概览
              </CardTitle>
              <CardDescription>
                只读展示当前标本的四计数库存；入库、调整与异常处理请前往库存管理。
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    label: '馆藏总数',
                    value: detail.total_quantity,
                    valueClass: 'text-foreground',
                  },
                  {
                    label: '可借库存',
                    value: detail.available_quantity,
                    valueClass: 'text-success',
                  },
                  {
                    label: '当前借出',
                    value: detail.borrowed_quantity,
                    valueClass: 'text-primary',
                  },
                  {
                    label: '异常待处理',
                    value: detail.abnormal_pending_quantity,
                    valueClass:
                      detail.abnormal_pending_quantity > 0
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                  },
                ].map((counter) => (
                  <div
                    key={counter.label}
                    className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-low/70 p-3.5"
                  >
                    <span className="text-[11px] font-medium leading-4 text-muted-foreground">
                      {counter.label}
                    </span>
                    <span
                      className={cn(
                        'numeric-tabular font-mono text-2xl font-semibold leading-8',
                        counter.valueClass,
                      )}
                    >
                      {formatNumber(counter.value)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs">
                <span className="text-muted-foreground">
                  库存数量由入库、借用归还与异常处理自动联动更新。
                </span>
                <Link
                  to="/inventory"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  前往库存管理
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Specimen image gallery */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle className="flex items-center gap-2">
                  <Images className="h-4 w-4 text-primary" aria-hidden="true" />
                  标本图片
                </CardTitle>
                <CardDescription>
                  上传标本图片、调整展示顺序并设置列表封面图。
                </CardDescription>
              </div>
              {canManageImages ? (
                <div className="flex flex-wrap items-center gap-2">
                  {uploadMutation.isPending ? (
                    <span className="numeric-tabular text-xs text-muted-foreground">
                      上传中{uploadProgress !== null ? ` ${uploadProgress}%` : '…'}
                    </span>
                  ) : null}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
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
                    上传图片
                  </Button>
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="pt-4">
              {images.length === 0 ? (
                <EmptyState
                  compact
                  title="暂无标本图片"
                  description="上传图片后可调整顺序并将其中一张设为封面。"
                  action={
                    canManageImages ? (
                      <Button
                        variant="outline"
                        size="sm"
                        loading={uploadMutation.isPending}
                        leftIcon={<ImagePlus className="h-3.5 w-3.5" />}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        上传图片
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {images.map((image, index) => {
                    const imageUrl = resolveMediaUrl(image.image_url || image.image_path);
                    const orderingBusy = orderMutation.isPending;
                    return (
                      <div
                        key={image.id}
                        className="flex flex-col overflow-hidden rounded-md border border-outline-variant bg-surface-low"
                      >
                        <div className="relative aspect-[4/3] w-full bg-surface-container">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={`标本图片 ${index + 1}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-outline">
                              <Images className="h-6 w-6" aria-hidden="true" />
                            </span>
                          )}
                          {image.is_cover ? (
                            <Badge
                              variant="primary"
                              size="sm"
                              className="absolute left-2 top-2 shadow-card"
                            >
                              封面
                            </Badge>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                          <span className="numeric-tabular text-xs text-muted-foreground">
                            排序 {index + 1}
                          </span>
                          {canManageImages ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label="图片上移"
                                disabled={index === 0 || orderingBusy}
                                onClick={() => moveImage(index, -1)}
                              >
                                <ArrowUp className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label="图片下移"
                                disabled={index === images.length - 1 || orderingBusy}
                                onClick={() => moveImage(index, 1)}
                              >
                                <ArrowDown className="h-4 w-4" />
                              </Button>
                              <Button
                                variant={image.is_cover ? 'subtle' : 'outline'}
                                size="sm"
                                disabled={image.is_cover || orderingBusy}
                                leftIcon={<Star className="h-3.5 w-3.5" />}
                                onClick={() => applyImageOrder(images, image.id)}
                              >
                                {image.is_cover ? '当前封面' : '设为封面'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:bg-destructive-container"
                                aria-label="删除图片"
                                disabled={removeImageMutation.isPending}
                                onClick={() => setDeleteImage(image)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {/* Delete image confirm modal */}
      <Modal
        open={Boolean(deleteImage)}
        onClose={() => {
          if (!removeImageMutation.isPending) {
            setDeleteImage(null);
          }
        }}
        title="确认删除图片"
        description="删除后该图片将无法恢复；如删除的是封面图，请重新设置封面。"
        size="sm"
        dismissible={!removeImageMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={removeImageMutation.isPending}
              onClick={() => setDeleteImage(null)}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={removeImageMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (deleteImage) {
                  removeImageMutation.mutate(deleteImage.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {deleteImage ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
            <Trash2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              确认删除该标本图片
              {deleteImage.is_cover ? '（当前封面图）' : ''}吗？该操作不可撤销。
            </span>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default SpecimenFormPage;
