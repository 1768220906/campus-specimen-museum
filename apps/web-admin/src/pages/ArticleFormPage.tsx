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
  FileText,
  ImagePlus,
  Pin,
  Save,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type ArticleStatus,
  type CreateArticlePayload,
  type UpdateArticlePayload,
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

interface ArticleFormState {
  title: string;
  category_id: string;
  author: string;
  summary: string;
  cover_image_path: string;
  cover_preview_url: string;
  content: string;
  is_pinned: boolean;
  status: ArticleStatus;
}

const EMPTY_FORM: ArticleFormState = {
  title: '',
  category_id: '',
  author: '',
  summary: '',
  cover_image_path: '',
  cover_preview_url: '',
  content: '',
  is_pinned: false,
  status: 'draft',
};

const ARTICLE_STATUS_META: Record<ArticleStatus, { label: string; variant: BadgeVariant }> = {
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

export function ArticleFormPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const { id } = useParams<{ id: string }>();

  const isEdit = Boolean(id);
  const parsedId = id ? Number(id) : null;
  const articleId =
    parsedId !== null && Number.isFinite(parsedId) && parsedId > 0 ? parsedId : null;
  const invalidId = isEdit && articleId === null;

  const [form, setForm] = useState<ArticleFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hydratedIdRef = useRef<number | null>(null);

  const canSubmit = hasPermission(isEdit ? 'article.update' : 'article.create');

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'article-categories', 'options'],
    queryFn: () => adminApi.articleCategories.list({ page: 1, page_size: 100 }),
    staleTime: 60_000,
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'articles', 'detail', articleId],
    queryFn: () => adminApi.articles.get(articleId as number),
    enabled: isEdit && articleId !== null,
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
      category_id: detail.category_id ? String(detail.category_id) : '',
      author: detail.author ?? '',
      summary: detail.summary ?? '',
      cover_image_path: detail.cover_image_path ?? '',
      cover_preview_url: detail.cover_image_url ?? '',
      content: detail.content ?? '',
      is_pinned: Boolean(detail.is_pinned),
      status: detail.status ?? 'draft',
    });
  }, [detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const basePayload = {
        category_id: Number(form.category_id),
        title: form.title.trim(),
        content: form.content.trim(),
        author: form.author.trim(),
        cover_image_path: form.cover_image_path.trim(),
        summary: form.summary.trim(),
        is_pinned: form.is_pinned,
      };

      if (isEdit && articleId !== null) {
        const payload: UpdateArticlePayload = basePayload;
        const result = await adminApi.articles.update(articleId, payload);
        return { mode: 'edit' as const, result };
      }

      const payload: CreateArticlePayload = {
        ...basePayload,
        status: form.status,
      };
      const result = await adminApi.articles.create(payload);
      return { mode: 'create' as const, result };
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'articles'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'article-categories'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      if (data.mode === 'create') {
        toast.success('科普文章已创建');
        navigate('/content');
      } else {
        toast.success('科普文章已保存');
        void queryClient.invalidateQueries({
          queryKey: ['admin', 'articles', 'detail', articleId],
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
      adminApi.media.uploadImage(file, 'article_cover', (progressEvent) => {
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

  const updateField = <K extends keyof ArticleFormState>(
    key: K,
    value: ArticleFormState[K],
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
      errors.title = '请输入文章标题';
    }
    if (!form.category_id) {
      errors.category_id = '请选择文章分类';
    }
    if (!form.author.trim()) {
      errors.author = '请输入作者';
    }
    if (!form.content.trim()) {
      errors.content = '请输入文章正文内容';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!validateForm()) {
      toast.warning('请先完善必填项', '文章标题、文章分类、作者与正文内容为必填项。');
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
          title="文章参数无效"
          description="当前文章编号无效，请返回科普内容管理重新选择。"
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
              ? '当前账号无权编辑科普文章，请联系超级管理员开通 article.update 权限。'
              : '当前账号无权发布科普文章，请联系超级管理员开通 article.create 权限。'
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
          title="正在加载文章详情…"
          description="正在获取科普文章内容、分类与封面信息。"
        />
      </div>
    );
  }

  if (isEdit && detailQuery.isError) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        {detailQuery.error instanceof ApiError && detailQuery.error.isForbidden ? (
          <ForbiddenState description="当前账号无权查看该科普文章详情。" />
        ) : (
          <ErrorState
            description={getApiErrorMessage(detailQuery.error, '文章详情加载失败，请稍后重试。')}
            onRetry={() => void detailQuery.refetch()}
          />
        )}
      </div>
    );
  }

  const detail = detailQuery.data;
  const categories = categoriesQuery.data?.items ?? [];
  const coverPreview = form.cover_preview_url
    ? resolveMediaUrl(form.cover_preview_url)
    : resolveMediaUrl(form.cover_image_path);
  const statusMeta = detail
    ? ARTICLE_STATUS_META[detail.status] ?? {
        label: detail.status_label ?? detail.status,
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
            {isEdit ? 'Edit Article · 编辑文章' : 'New Article · 发布文章'}
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            {isEdit ? detail?.title || '编辑科普文章' : '发布科普文章'}
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            {isEdit
              ? '编辑科普文章标题、分类、作者、摘要、封面与正文内容。'
              : '撰写科普文章并设置分类、作者、封面、摘要与置顶状态。'}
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
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              基础信息
            </CardTitle>
            <CardDescription>文章标题、所属分类、作者与发布状态。</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
            <Input
              label="文章标题"
              required
              value={form.title}
              placeholder="请输入科普文章标题"
              error={fieldErrors.title}
              onChange={(event) => updateField('title', event.target.value)}
              containerClassName="md:col-span-2"
            />
            <Select
              label="文章分类"
              required
              value={form.category_id}
              error={
                fieldErrors.category_id ??
                (categoriesQuery.isError ? '文章分类加载失败，请刷新重试' : undefined)
              }
              onChange={(event) => updateField('category_id', event.target.value)}
            >
              <option value="">请选择文章分类</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.is_enabled ? '' : '（已停用）'}
                </option>
              ))}
            </Select>
            <Input
              label="作者"
              required
              leftIcon={User}
              value={form.author}
              placeholder="请输入作者姓名或署名"
              error={fieldErrors.author}
              onChange={(event) => updateField('author', event.target.value)}
            />
            {isEdit ? (
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <span className="text-xs font-medium text-foreground">发布状态</span>
                <div className="flex h-10 items-center rounded-md border border-outline-variant bg-surface-container px-3 text-sm text-muted-foreground">
                  {detail?.status
                    ? ARTICLE_STATUS_META[detail.status]?.label ?? detail.status
                    : '—'}
                </div>
                <p className="text-xs text-muted-foreground">
                  发布状态请在科普内容列表通过发布 / 下线按钮切换
                </p>
              </div>
            ) : (
              <Select
                label="发布状态"
                value={form.status}
                error={fieldErrors.status}
                hint="草稿仅后台可见，发布后在小程序端展示"
                onChange={(event) =>
                  updateField('status', event.target.value as ArticleStatus)
                }
              >
                <option value="draft">草稿</option>
                <option value="published">已发布</option>
                <option value="offline">已下线</option>
              </Select>
            )}
            <Textarea
              label="文章摘要"
              rows={3}
              value={form.summary}
              placeholder="简要概括文章核心内容，用于列表页展示"
              error={fieldErrors.summary}
              onChange={(event) => updateField('summary', event.target.value)}
              containerClassName="md:col-span-2"
            />

            {/* Cover upload */}
            <div className="flex flex-col gap-2 md:col-span-2">
              <span className="text-xs font-medium text-foreground">文章封面</span>
              <div className="flex flex-col gap-4 rounded-md border border-outline-variant bg-surface-low/70 p-4 sm:flex-row sm:items-center">
                <div className="relative aspect-[16/9] w-full max-w-[280px] shrink-0 overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                  {coverPreview ? (
                    <img
                      src={coverPreview}
                      alt="文章封面预览"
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
                    支持 JPG、PNG、WebP 等图片格式，建议使用 16:9 横图作为文章封面。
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

            <label className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 md:col-span-2">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
                checked={form.is_pinned}
                onChange={(event) => updateField('is_pinned', event.target.checked)}
              />
              <span className="flex flex-col gap-0.5">
                <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Pin className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  置顶文章
                </span>
                <span className="text-xs leading-[18px] text-muted-foreground">
                  开启后该文章将在小程序科普文章列表中优先展示。
                </span>
              </span>
            </label>
          </CardContent>
        </Card>

        {/* Content */}
        <Card>
          <CardHeader>
            <CardTitle>文章正文</CardTitle>
            <CardDescription>填写科普文章正文内容，将在小程序文章详情页展示。</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <Textarea
              label="正文内容"
              required
              rows={16}
              value={form.content}
              placeholder="请输入科普文章正文内容"
              error={fieldErrors.content}
              onChange={(event) => updateField('content', event.target.value)}
              className="min-h-[320px]"
            />
          </CardContent>
        </Card>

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
            {isEdit ? '保存修改' : '发布文章'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default ArticleFormPage;
