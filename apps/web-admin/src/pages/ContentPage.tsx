import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarDays,
  ClipboardList,
  FolderTree,
  Pencil,
  Pin,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type ActivityCategory,
  type ActivityItem,
  type ActivityPublishStatus,
  type ArticleCategory,
  type ArticleItem,
  type ArticleStatus,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import { cn, formatDateTime, formatNumber, resolveMediaUrl } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';

type ContentTab = 'activities' | 'articles';

const ACTIVITY_CATEGORY_LABELS: Record<ActivityCategory, string> = {
  specimen_making: '标本制作',
  lecture: '科普讲座',
  campus_tour: '校园参观',
  other: '其他',
};

const PUBLISH_STATUS_META: Record<
  ActivityPublishStatus,
  { label: string; variant: BadgeVariant }
> = {
  draft: { label: '草稿', variant: 'warning' },
  published: { label: '已发布', variant: 'success' },
  offline: { label: '已下线', variant: 'neutral' },
};

const ACTIVITY_DISPLAY_STATUS_LABELS: Record<string, string> = {
  not_started: '未开始',
  registration_open: '报名中',
  registration_closed: '报名截止',
  ongoing: '进行中',
  ended: '已结束',
};

const ARTICLE_STATUS_META: Record<ArticleStatus, { label: string; variant: BadgeVariant }> = {
  draft: { label: '草稿', variant: 'warning' },
  published: { label: '已发布', variant: 'success' },
  offline: { label: '已下线', variant: 'neutral' },
};

interface CategoryFormState {
  name: string;
  sort_order: string;
  is_enabled: boolean;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: '',
  sort_order: '0',
  is_enabled: true,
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

export function ContentPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { hasPermission, hasAnyPermission } = useAuth();

  const canViewActivity = hasPermission('activity.view');
  const canViewArticle = hasPermission('article.view');
  const canViewCategory = hasPermission('article_category.view');

  const canCreateActivity = hasPermission('activity.create');
  const canUpdateActivity = hasPermission('activity.update');
  const canStatusActivity = hasPermission('activity.status');
  const canDeleteActivity = hasPermission('activity.delete');
  const canViewRegistrations = hasPermission('activity.registration_view');

  const canCreateArticle = hasPermission('article.create');
  const canUpdateArticle = hasPermission('article.update');
  const canStatusArticle = hasPermission('article.status');
  const canDeleteArticle = hasPermission('article.delete');

  const canCreateCategory = hasPermission('article_category.create');
  const canUpdateCategory = hasPermission('article_category.update');
  const canDeleteCategory = hasPermission('article_category.delete');

  const canAccessPage = hasAnyPermission([
    'activity.view',
    'article.view',
    'article_category.view',
  ]);

  const resolveDefaultTab = (): ContentTab => {
    if (canViewActivity) return 'activities';
    if (canViewArticle) return 'articles';
    return 'activities';
  };

  const [activeTab, setActiveTab] = useState<ContentTab>(resolveDefaultTab);

  useEffect(() => {
    if (activeTab === 'activities' && !canViewActivity && canViewArticle) {
      setActiveTab('articles');
    }
    if (activeTab === 'articles' && !canViewArticle && canViewActivity) {
      setActiveTab('activities');
    }
  }, [activeTab, canViewActivity, canViewArticle]);

  /* ---------------- Activities tab state ---------------- */
  const [activityKeywordInput, setActivityKeywordInput] = useState('');
  const [activityKeyword, setActivityKeyword] = useState('');
  const [activityStatus, setActivityStatus] = useState<'' | ActivityPublishStatus>('');
  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(10);
  const [activityDeleteTarget, setActivityDeleteTarget] = useState<ActivityItem | null>(null);
  const [activityDeleteError, setActivityDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActivityKeyword(activityKeywordInput.trim());
      setActivityPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [activityKeywordInput]);

  /* ---------------- Articles tab state ---------------- */
  const [articleKeywordInput, setArticleKeywordInput] = useState('');
  const [articleKeyword, setArticleKeyword] = useState('');
  const [articleCategoryId, setArticleCategoryId] = useState('');
  const [articleStatus, setArticleStatus] = useState<'' | ArticleStatus>('');
  const [articlePage, setArticlePage] = useState(1);
  const [articlePageSize, setArticlePageSize] = useState(10);
  const [articleDeleteTarget, setArticleDeleteTarget] = useState<ArticleItem | null>(null);
  const [articleDeleteError, setArticleDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setArticleKeyword(articleKeywordInput.trim());
      setArticlePage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [articleKeywordInput]);

  /* ---------------- Article categories modal state ---------------- */
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ArticleCategory | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [categoryFormErrors, setCategoryFormErrors] = useState<Record<string, string>>({});
  const [categoryDeleteTarget, setCategoryDeleteTarget] = useState<ArticleCategory | null>(null);
  const [categoryDeleteError, setCategoryDeleteError] = useState<string | null>(null);

  /* ---------------- Queries ---------------- */
  const activitiesQuery = useQuery({
    queryKey: [
      'admin',
      'activities',
      'list',
      { page: activityPage, pageSize: activityPageSize, keyword: activityKeyword, status: activityStatus },
    ],
    queryFn: () =>
      adminApi.activities.list({
        page: activityPage,
        page_size: activityPageSize,
        keyword: activityKeyword || undefined,
        publish_status: activityStatus || undefined,
      }),
    enabled: canViewActivity,
    placeholderData: keepPreviousData,
  });

  const articlesQuery = useQuery({
    queryKey: [
      'admin',
      'articles',
      'list',
      {
        page: articlePage,
        pageSize: articlePageSize,
        keyword: articleKeyword,
        categoryId: articleCategoryId,
        status: articleStatus,
      },
    ],
    queryFn: () =>
      adminApi.articles.list({
        page: articlePage,
        page_size: articlePageSize,
        keyword: articleKeyword || undefined,
        category_id: articleCategoryId ? Number(articleCategoryId) : undefined,
        status: articleStatus || undefined,
      }),
    enabled: canViewArticle,
    placeholderData: keepPreviousData,
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'article-categories', 'list', { page: 1, pageSize: 100 }],
    queryFn: () => adminApi.articleCategories.list({ page: 1, page_size: 100 }),
    enabled: canViewCategory || canViewArticle,
  });

  const invalidateActivities = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'activities'] });
  };
  const invalidateArticles = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'articles'] });
  };
  const invalidateCategories = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'article-categories'] });
  };

  /* ---------------- Activity mutations ---------------- */
  const activityStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ActivityPublishStatus }) =>
      adminApi.activities.updateStatus(id, { publish_status: status }),
    onSuccess: (_result, variables) => {
      toast.success(variables.status === 'published' ? '活动已发布' : '活动已下线');
      invalidateActivities();
    },
    onError: (error) => {
      toast.error('活动状态更新失败', getApiErrorMessage(error));
    },
  });

  const activityDeleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.activities.remove(id),
    onSuccess: () => {
      toast.success('活动已删除');
      setActivityDeleteTarget(null);
      setActivityDeleteError(null);
      if (
        activitiesQuery.data &&
        activitiesQuery.data.items.length === 1 &&
        activityPage > 1
      ) {
        setActivityPage(activityPage - 1);
      }
      invalidateActivities();
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '删除活动失败');
      setActivityDeleteError(message);
      toast.error('删除失败', message);
    },
  });

  /* ---------------- Article mutations ---------------- */
  const articleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: ArticleStatus }) =>
      adminApi.articles.updateStatus(id, { status }),
    onSuccess: (_result, variables) => {
      toast.success(variables.status === 'published' ? '文章已发布' : '文章已下线');
      invalidateArticles();
    },
    onError: (error) => {
      toast.error('文章状态更新失败', getApiErrorMessage(error));
    },
  });

  const articleDeleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.articles.remove(id),
    onSuccess: () => {
      toast.success('文章已删除');
      setArticleDeleteTarget(null);
      setArticleDeleteError(null);
      if (articlesQuery.data && articlesQuery.data.items.length === 1 && articlePage > 1) {
        setArticlePage(articlePage - 1);
      }
      invalidateArticles();
    },
    onError: (error) => {
      const message = getApiErrorMessage(error, '删除文章失败');
      setArticleDeleteError(message);
      toast.error('删除失败', message);
    },
  });

  /* ---------------- Article category mutations ---------------- */
  const categorySaveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: categoryForm.name.trim(),
        sort_order: Number(categoryForm.sort_order),
        is_enabled: categoryForm.is_enabled,
      };
      if (editingCategory) {
        return adminApi.articleCategories.update(editingCategory.id, payload);
      }
      return adminApi.articleCategories.create(payload);
    },
    onSuccess: () => {
      toast.success(editingCategory ? '文章分类已更新' : '文章分类已创建');
      setCategoryFormOpen(false);
      setEditingCategory(null);
      setCategoryFormErrors({});
      invalidateCategories();
    },
    onError: (error) => {
      setCategoryFormErrors((prev) => ({ ...prev, ...mapApiFieldErrors(error) }));
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const categoryDeleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.articleCategories.remove(id),
    onSuccess: () => {
      toast.success('文章分类已删除');
      setCategoryDeleteTarget(null);
      setCategoryDeleteError(null);
      invalidateCategories();
    },
    onError: (error) => {
      const message =
        error instanceof ApiError && error.code === 40901
          ? '该分类下仍有关联文章，无法删除。请先调整或删除关联文章后再试。'
          : getApiErrorMessage(error, '删除文章分类失败');
      setCategoryDeleteError(message);
      toast.error('删除失败', message);
    },
  });

  /* ---------------- Category modal handlers ---------------- */
  const openCategoryCreate = () => {
    setEditingCategory(null);
    setCategoryForm(EMPTY_CATEGORY_FORM);
    setCategoryFormErrors({});
    setCategoryFormOpen(true);
  };

  const openCategoryEdit = (category: ArticleCategory) => {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name,
      sort_order: String(category.sort_order ?? 0),
      is_enabled: category.is_enabled,
    });
    setCategoryFormErrors({});
    setCategoryFormOpen(true);
  };

  const handleCategorySave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!categoryForm.name.trim()) {
      errors.name = '请输入分类名称';
    }
    const sortOrder = Number(categoryForm.sort_order);
    if (
      categoryForm.sort_order.trim() === '' ||
      !Number.isInteger(sortOrder) ||
      sortOrder < 0
    ) {
      errors.sort_order = '排序值需为非负整数';
    }
    setCategoryFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    categorySaveMutation.mutate();
  };

  const closeCategoryModal = () => {
    if (categorySaveMutation.isPending || categoryDeleteMutation.isPending) {
      return;
    }
    setCategoryModalOpen(false);
    setCategoryFormOpen(false);
    setEditingCategory(null);
    setCategoryForm(EMPTY_CATEGORY_FORM);
    setCategoryFormErrors({});
    setCategoryDeleteTarget(null);
    setCategoryDeleteError(null);
  };

  if (!canAccessPage) {
    return (
      <ForbiddenState description="当前账号无权访问科普内容模块，请联系超级管理员开通相关权限。" />
    );
  }

  const categories = categoriesQuery.data?.items ?? [];
  const activityStatusMeta = (item: ActivityItem) =>
    PUBLISH_STATUS_META[item.publish_status] ?? {
      label: item.publish_status,
      variant: 'neutral' as BadgeVariant,
    };
  const articleStatusMeta = (item: ArticleItem) =>
    ARTICLE_STATUS_META[item.status] ?? {
      label: item.status_label ?? item.status,
      variant: 'neutral' as BadgeVariant,
    };

  const activityData = activitiesQuery.data;
  const activityItems = activityData?.items ?? [];
  const activityPagination = activityData?.pagination;
  const activityForbidden =
    activitiesQuery.error instanceof ApiError && activitiesQuery.error.isForbidden;

  const articleData = articlesQuery.data;
  const articleItems = articleData?.items ?? [];
  const articlePagination = articleData?.pagination;
  const articleForbidden =
    articlesQuery.error instanceof ApiError && articlesQuery.error.isForbidden;

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Science Content · 科普内容
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            科普内容与活动管理
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            管理科普活动、科普文章与文章分类，支持发布、下线与内容维护。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewCategory ? (
            <Button
              variant="outline"
              size="md"
              leftIcon={<FolderTree className="h-4 w-4" />}
              onClick={() => setCategoryModalOpen(true)}
            >
              文章分类管理
            </Button>
          ) : null}
          {activeTab === 'activities' && canViewActivity ? (
            <Button
              variant="outline"
              size="md"
              loading={activitiesQuery.isFetching}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void activitiesQuery.refetch()}
            >
              刷新列表
            </Button>
          ) : null}
          {activeTab === 'articles' && canViewArticle ? (
            <Button
              variant="outline"
              size="md"
              loading={articlesQuery.isFetching}
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void articlesQuery.refetch()}
            >
              刷新列表
            </Button>
          ) : null}
          {activeTab === 'activities' && canViewActivity && canCreateActivity ? (
            <Button
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => navigate('/content/activities/new')}
            >
              发布活动
            </Button>
          ) : null}
          {activeTab === 'articles' && canViewArticle && canCreateArticle ? (
            <Button
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => navigate('/content/articles/new')}
            >
              发布科普文章
            </Button>
          ) : null}
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-2">
        {canViewActivity ? (
          <button
            type="button"
            onClick={() => setActiveTab('activities')}
            className={cn(
              'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-state',
              activeTab === 'activities'
                ? 'bg-primary text-primary-foreground shadow-card'
                : 'text-muted-foreground hover:bg-surface-container hover:text-foreground',
            )}
          >
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            科普活动
          </button>
        ) : null}
        {canViewArticle ? (
          <button
            type="button"
            onClick={() => setActiveTab('articles')}
            className={cn(
              'inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-state',
              activeTab === 'articles'
                ? 'bg-primary text-primary-foreground shadow-card'
                : 'text-muted-foreground hover:bg-surface-container hover:text-foreground',
            )}
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            科普文章
          </button>
        ) : null}
      </div>

      {/* ============ Activities tab ============ */}
      {activeTab === 'activities' && canViewActivity ? (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <Input
                  label="搜索活动"
                  leftIcon={Search}
                  placeholder="输入活动标题或地点关键词"
                  value={activityKeywordInput}
                  onChange={(event) => setActivityKeywordInput(event.target.value)}
                  containerClassName="md:col-span-2"
                />
                <Select
                  label="发布状态"
                  value={activityStatus}
                  onChange={(event) => {
                    setActivityStatus(event.target.value as '' | ActivityPublishStatus);
                    setActivityPage(1);
                  }}
                >
                  <option value="">全部状态</option>
                  <option value="draft">草稿</option>
                  <option value="published">已发布</option>
                  <option value="offline">已下线</option>
                </Select>
                <div className="flex items-end justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setActivityKeywordInput('');
                      setActivityKeyword('');
                      setActivityStatus('');
                      setActivityPage(1);
                    }}
                  >
                    重置筛选
                  </Button>
                </div>
              </div>
              <p className="numeric-tabular text-xs text-muted-foreground">
                共 {formatNumber(activityPagination?.total ?? 0)} 场科普活动
              </p>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            {activitiesQuery.isPending ? (
              <LoadingState
                className="rounded-none border-0 shadow-none"
                title="正在加载科普活动…"
                description="正在获取活动列表与报名情况。"
              />
            ) : activitiesQuery.isError ? (
              activityForbidden ? (
                <ForbiddenState
                  className="rounded-none border-0 shadow-none"
                  description="当前账号无权查看科普活动，请联系超级管理员开通相关权限。"
                />
              ) : (
                <ErrorState
                  className="rounded-none border-0 shadow-none"
                  description={getApiErrorMessage(activitiesQuery.error, '科普活动加载失败，请稍后重试。')}
                  onRetry={() => void activitiesQuery.refetch()}
                />
              )
            ) : activityItems.length === 0 ? (
              <EmptyState
                className="rounded-none border-0 shadow-none"
                title="暂无科普活动"
                description={
                  activityKeyword || activityStatus
                    ? '当前筛选条件下没有匹配的科普活动。'
                    : '还没有创建科普活动，发布后即可在小程序端展示并接受报名。'
                }
                action={
                  canCreateActivity ? (
                    <Button
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() => navigate('/content/activities/new')}
                    >
                      发布活动
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1040px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium">活动</th>
                        <th className="px-4 py-3 font-medium">分类</th>
                        <th className="px-4 py-3 font-medium">活动时间</th>
                        <th className="px-4 py-3 font-medium">地点</th>
                        <th className="px-4 py-3 font-medium">报名 / 容量</th>
                        <th className="px-4 py-3 font-medium">状态</th>
                        <th className="px-4 py-3 text-right font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activityItems.map((activity) => {
                        const statusMeta = activityStatusMeta(activity);
                        const toggling =
                          activityStatusMutation.isPending &&
                          activityStatusMutation.variables?.id === activity.id;
                        const cover = resolveMediaUrl(
                          activity.cover_image_url || activity.cover_image_path,
                        );
                        return (
                          <tr
                            key={activity.id}
                            className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                                  {cover ? (
                                    <img
                                      src={cover}
                                      alt={activity.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center text-outline">
                                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                                    </span>
                                  )}
                                </div>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                  <span className="max-w-[220px] truncate font-medium text-foreground">
                                    {activity.title}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {ACTIVITY_DISPLAY_STATUS_LABELS[activity.display_status] ??
                                      activity.display_status}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-foreground">
                              {ACTIVITY_CATEGORY_LABELS[activity.category] ?? activity.category}
                            </td>
                            <td className="px-4 py-3 text-xs leading-5 text-muted-foreground">
                              <div className="numeric-tabular">
                                {formatDateTime(activity.start_at)}
                              </div>
                              <div className="numeric-tabular">
                                至 {formatDateTime(activity.end_at)}
                              </div>
                            </td>
                            <td className="max-w-[160px] px-4 py-3 text-xs text-muted-foreground">
                              <span className="line-clamp-2">{activity.location || '—'}</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="numeric-tabular font-mono text-xs text-foreground">
                                {formatNumber(activity.occupied_count)} /{' '}
                                {formatNumber(activity.capacity)}
                              </div>
                              <div className="numeric-tabular text-[11px] text-muted-foreground">
                                剩余 {formatNumber(activity.remaining_count)} 位
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1">
                                <Badge variant={statusMeta.variant} size="sm" dot>
                                  {statusMeta.label}
                                </Badge>
                                <span className="text-[11px] text-muted-foreground">
                                  {ACTIVITY_DISPLAY_STATUS_LABELS[activity.display_status] ??
                                    activity.display_status}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {canUpdateActivity ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                    onClick={() =>
                                      navigate(`/content/activities/${activity.id}/edit`)
                                    }
                                  >
                                    编辑
                                  </Button>
                                ) : null}
                                {canViewRegistrations ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Users className="h-3.5 w-3.5" />}
                                    onClick={() =>
                                      navigate(`/content/activities/${activity.id}/registrations`)
                                    }
                                  >
                                    报名名单
                                  </Button>
                                ) : null}
                                {canStatusActivity ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    loading={toggling}
                                    leftIcon={
                                      activity.publish_status === 'published' ? (
                                        <PowerOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Power className="h-3.5 w-3.5" />
                                      )
                                    }
                                    onClick={() =>
                                      activityStatusMutation.mutate({
                                        id: activity.id,
                                        status:
                                          activity.publish_status === 'published'
                                            ? 'offline'
                                            : 'published',
                                      })
                                    }
                                  >
                                    {activity.publish_status === 'published' ? '下线' : '发布'}
                                  </Button>
                                ) : null}
                                {canDeleteActivity ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive-container"
                                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                    onClick={() => {
                                      setActivityDeleteError(null);
                                      setActivityDeleteTarget(activity);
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
                {activityPagination ? (
                  <Pagination
                    page={activityPage}
                    pageSize={activityPageSize}
                    total={activityPagination.total}
                    totalPages={activityPagination.total_pages}
                    onChange={setActivityPage}
                    onPageSizeChange={(nextSize) => {
                      setActivityPageSize(nextSize);
                      setActivityPage(1);
                    }}
                  />
                ) : null}
              </>
            )}
          </Card>
        </>
      ) : null}

      {/* ============ Articles tab ============ */}
      {activeTab === 'articles' && canViewArticle ? (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                <Input
                  label="搜索文章"
                  leftIcon={Search}
                  placeholder="输入文章标题或作者关键词"
                  value={articleKeywordInput}
                  onChange={(event) => setArticleKeywordInput(event.target.value)}
                  containerClassName="md:col-span-2"
                />
                <Select
                  label="文章分类"
                  value={articleCategoryId}
                  onChange={(event) => {
                    setArticleCategoryId(event.target.value);
                    setArticlePage(1);
                  }}
                >
                  <option value="">全部分类</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                      {category.is_enabled ? '' : '（已停用）'}
                    </option>
                  ))}
                </Select>
                <Select
                  label="发布状态"
                  value={articleStatus}
                  onChange={(event) => {
                    setArticleStatus(event.target.value as '' | ArticleStatus);
                    setArticlePage(1);
                  }}
                >
                  <option value="">全部状态</option>
                  <option value="draft">草稿</option>
                  <option value="published">已发布</option>
                  <option value="offline">已下线</option>
                </Select>
                <div className="flex items-end justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setArticleKeywordInput('');
                      setArticleKeyword('');
                      setArticleCategoryId('');
                      setArticleStatus('');
                      setArticlePage(1);
                    }}
                  >
                    重置筛选
                  </Button>
                </div>
              </div>
              <p className="numeric-tabular text-xs text-muted-foreground">
                共 {formatNumber(articlePagination?.total ?? 0)} 篇科普文章
              </p>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            {articlesQuery.isPending ? (
              <LoadingState
                className="rounded-none border-0 shadow-none"
                title="正在加载科普文章…"
                description="正在获取文章列表与阅读数据。"
              />
            ) : articlesQuery.isError ? (
              articleForbidden ? (
                <ForbiddenState
                  className="rounded-none border-0 shadow-none"
                  description="当前账号无权查看科普文章，请联系超级管理员开通相关权限。"
                />
              ) : (
                <ErrorState
                  className="rounded-none border-0 shadow-none"
                  description={getApiErrorMessage(articlesQuery.error, '科普文章加载失败，请稍后重试。')}
                  onRetry={() => void articlesQuery.refetch()}
                />
              )
            ) : articleItems.length === 0 ? (
              <EmptyState
                className="rounded-none border-0 shadow-none"
                title="暂无科普文章"
                description={
                  articleKeyword || articleCategoryId || articleStatus
                    ? '当前筛选条件下没有匹配的科普文章。'
                    : '还没有发布科普文章，创建后可设置分类、封面、摘要与置顶。'
                }
                action={
                  canCreateArticle ? (
                    <Button
                      leftIcon={<Plus className="h-4 w-4" />}
                      onClick={() => navigate('/content/articles/new')}
                    >
                      发布科普文章
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1040px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                        <th className="px-4 py-3 font-medium">文章</th>
                        <th className="px-4 py-3 font-medium">分类</th>
                        <th className="px-4 py-3 font-medium">作者</th>
                        <th className="px-4 py-3 font-medium">阅读 / 收藏</th>
                        <th className="px-4 py-3 font-medium">状态</th>
                        <th className="px-4 py-3 font-medium">发布时间</th>
                        <th className="px-4 py-3 text-right font-medium">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {articleItems.map((article) => {
                        const statusMeta = articleStatusMeta(article);
                        const toggling =
                          articleStatusMutation.isPending &&
                          articleStatusMutation.variables?.id === article.id;
                        const cover = resolveMediaUrl(
                          article.cover_image_url || article.cover_image_path,
                        );
                        return (
                          <tr
                            key={article.id}
                            className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                                  {cover ? (
                                    <img
                                      src={cover}
                                      alt={article.title}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <span className="flex h-full w-full items-center justify-center text-outline">
                                      <ClipboardList className="h-4 w-4" aria-hidden="true" />
                                    </span>
                                  )}
                                </div>
                                <div className="flex min-w-0 flex-col gap-0.5">
                                  <span className="flex max-w-[240px] items-center gap-1.5">
                                    <span className="truncate font-medium text-foreground">
                                      {article.title}
                                    </span>
                                    {article.is_pinned ? (
                                      <Pin
                                        className="h-3.5 w-3.5 shrink-0 text-secondary"
                                        aria-label="置顶"
                                      />
                                    ) : null}
                                  </span>
                                  <span className="max-w-[240px] truncate text-xs text-muted-foreground">
                                    {article.summary || '—'}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-foreground">
                              {article.category_name || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-foreground">
                              {article.author || '—'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="numeric-tabular font-mono text-xs text-foreground">
                                {formatNumber(article.view_count)}
                              </div>
                              <div className="numeric-tabular text-[11px] text-muted-foreground">
                                收藏 {formatNumber(article.favorite_count ?? 0)}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant={statusMeta.variant} size="sm" dot>
                                {article.status_label ?? statusMeta.label}
                              </Badge>
                            </td>
                            <td className="numeric-tabular px-4 py-3 text-xs text-muted-foreground">
                              {formatDateTime(article.published_at)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {canUpdateArticle ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                    onClick={() =>
                                      navigate(`/content/articles/${article.id}/edit`)
                                    }
                                  >
                                    编辑
                                  </Button>
                                ) : null}
                                {canStatusArticle ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    loading={toggling}
                                    leftIcon={
                                      article.status === 'published' ? (
                                        <PowerOff className="h-3.5 w-3.5" />
                                      ) : (
                                        <Power className="h-3.5 w-3.5" />
                                      )
                                    }
                                    onClick={() =>
                                      articleStatusMutation.mutate({
                                        id: article.id,
                                        status:
                                          article.status === 'published'
                                            ? 'offline'
                                            : 'published',
                                      })
                                    }
                                  >
                                    {article.status === 'published' ? '下线' : '发布'}
                                  </Button>
                                ) : null}
                                {canDeleteArticle ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive-container"
                                    leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                    onClick={() => {
                                      setArticleDeleteError(null);
                                      setArticleDeleteTarget(article);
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
                {articlePagination ? (
                  <Pagination
                    page={articlePage}
                    pageSize={articlePageSize}
                    total={articlePagination.total}
                    totalPages={articlePagination.total_pages}
                    onChange={setArticlePage}
                    onPageSizeChange={(nextSize) => {
                      setArticlePageSize(nextSize);
                      setArticlePage(1);
                    }}
                  />
                ) : null}
              </>
            )}
          </Card>
        </>
      ) : null}

      {/* ============ Activity delete confirm ============ */}
      <Modal
        open={Boolean(activityDeleteTarget)}
        onClose={() => {
          if (!activityDeleteMutation.isPending) {
            setActivityDeleteTarget(null);
            setActivityDeleteError(null);
          }
        }}
        title="确认删除科普活动"
        description="删除后该活动将无法在小程序端展示，历史报名记录将按系统规则保留。"
        size="sm"
        dismissible={!activityDeleteMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={activityDeleteMutation.isPending}
              onClick={() => {
                setActivityDeleteTarget(null);
                setActivityDeleteError(null);
              }}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={activityDeleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (activityDeleteTarget) {
                  activityDeleteMutation.mutate(activityDeleteTarget.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {activityDeleteTarget ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                确认删除活动「{activityDeleteTarget.title}」吗？
                {activityDeleteTarget.occupied_count > 0 ? (
                  <> 当前已有 {activityDeleteTarget.occupied_count} 人占用名额。</>
                ) : null}
              </span>
            </div>
            {activityDeleteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activityDeleteError}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* ============ Article delete confirm ============ */}
      <Modal
        open={Boolean(articleDeleteTarget)}
        onClose={() => {
          if (!articleDeleteMutation.isPending) {
            setArticleDeleteTarget(null);
            setArticleDeleteError(null);
          }
        }}
        title="确认删除科普文章"
        description="删除后该文章将无法在小程序端查看，该操作不可撤销。"
        size="sm"
        dismissible={!articleDeleteMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={articleDeleteMutation.isPending}
              onClick={() => {
                setArticleDeleteTarget(null);
                setArticleDeleteError(null);
              }}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={articleDeleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (articleDeleteTarget) {
                  articleDeleteMutation.mutate(articleDeleteTarget.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {articleDeleteTarget ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                确认删除文章「{articleDeleteTarget.title}」吗？
                {articleDeleteTarget.status === 'published'
                  ? ' 该文章当前处于已发布状态。'
                  : ''}
              </span>
            </div>
            {articleDeleteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{articleDeleteError}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* ============ Article category management modal ============ */}
      <Modal
        open={categoryModalOpen}
        onClose={closeCategoryModal}
        title="文章分类管理"
        description="维护科普文章的分类名称、排序与启用状态；停用后新建文章时不可选择。"
        size="xl"
        dismissible={
          !categorySaveMutation.isPending && !categoryDeleteMutation.isPending
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="numeric-tabular text-xs text-muted-foreground">
              共 {formatNumber(categories.length)} 个文章分类
            </span>
            {canCreateCategory && !categoryFormOpen ? (
              <Button
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={openCategoryCreate}
              >
                新建分类
              </Button>
            ) : null}
          </div>

          {categoryFormOpen ? (
            <form
              onSubmit={handleCategorySave}
              noValidate
              className="flex flex-col gap-3 rounded-md border border-outline-variant bg-surface-low/70 p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={editingCategory ? '编辑分类名称' : '新分类名称'}
                  required
                  value={categoryForm.name}
                  placeholder="例如 植物科普"
                  error={categoryFormErrors.name}
                  onChange={(event) => {
                    setCategoryForm((prev) => ({ ...prev, name: event.target.value }));
                    setCategoryFormErrors((prev) => {
                      if (!('name' in prev)) return prev;
                      const next = { ...prev };
                      delete next.name;
                      return next;
                    });
                  }}
                />
                <Input
                  label="排序值"
                  type="number"
                  min={0}
                  step={1}
                  value={categoryForm.sort_order}
                  hint="数值越小越靠前"
                  error={categoryFormErrors.sort_order}
                  onChange={(event) => {
                    setCategoryForm((prev) => ({ ...prev, sort_order: event.target.value }));
                    setCategoryFormErrors((prev) => {
                      if (!('sort_order' in prev)) return prev;
                      const next = { ...prev };
                      delete next.sort_order;
                      return next;
                    });
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
                    checked={categoryForm.is_enabled}
                    onChange={(event) =>
                      setCategoryForm((prev) => ({
                        ...prev,
                        is_enabled: event.target.checked,
                      }))
                    }
                  />
                  启用分类
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={categorySaveMutation.isPending}
                    onClick={() => {
                      setCategoryFormOpen(false);
                      setEditingCategory(null);
                      setCategoryFormErrors({});
                    }}
                  >
                    取消
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    loading={categorySaveMutation.isPending}
                  >
                    {editingCategory ? '保存修改' : '创建分类'}
                  </Button>
                </div>
              </div>
            </form>
          ) : null}

          {categoriesQuery.isPending ? (
            <LoadingState compact title="正在加载文章分类…" />
          ) : categoriesQuery.isError ? (
            <ErrorState
              compact
              description={getApiErrorMessage(categoriesQuery.error, '文章分类加载失败，请稍后重试。')}
              onRetry={() => void categoriesQuery.refetch()}
            />
          ) : categories.length === 0 ? (
            <EmptyState
              compact
              title="暂无文章分类"
              description="还没有创建文章分类，创建后即可用于科普文章归类。"
              action={
                canCreateCategory ? (
                  <Button
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={openCategoryCreate}
                  >
                    新建分类
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-md border border-outline-variant">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                    <th className="px-4 py-2.5 font-medium">分类名称</th>
                    <th className="px-4 py-2.5 font-medium">排序</th>
                    <th className="px-4 py-2.5 font-medium">文章数量</th>
                    <th className="px-4 py-2.5 font-medium">状态</th>
                    <th className="px-4 py-2.5 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((category) => (
                    <tr
                      key={category.id}
                      className="border-b border-outline-variant/60 last:border-b-0 hover:bg-surface-low/60"
                    >
                      <td className="px-4 py-2.5 font-medium text-foreground">
                        {category.name}
                      </td>
                      <td className="numeric-tabular px-4 py-2.5 font-mono text-xs text-foreground">
                        {formatNumber(category.sort_order)}
                      </td>
                      <td className="numeric-tabular px-4 py-2.5 font-mono text-xs text-foreground">
                        {formatNumber(category.article_count ?? 0)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={category.is_enabled ? 'success' : 'neutral'} size="sm" dot>
                          {category.is_enabled ? '启用' : '停用'}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {canUpdateCategory ? (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => openCategoryEdit(category)}
                            >
                              编辑
                            </Button>
                          ) : null}
                          {canDeleteCategory ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:bg-destructive-container"
                              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setCategoryDeleteError(null);
                                setCategoryDeleteTarget(category);
                              }}
                            >
                              删除
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="outline" onClick={closeCategoryModal}>
              关闭
            </Button>
          </div>
        </div>
      </Modal>

      {/* ============ Article category delete confirm ============ */}
      <Modal
        open={Boolean(categoryDeleteTarget)}
        onClose={() => {
          if (!categoryDeleteMutation.isPending) {
            setCategoryDeleteTarget(null);
            setCategoryDeleteError(null);
          }
        }}
        title="确认删除文章分类"
        description="删除后该分类将不可再用于科普文章归类。"
        size="sm"
        dismissible={!categoryDeleteMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={categoryDeleteMutation.isPending}
              onClick={() => {
                setCategoryDeleteTarget(null);
                setCategoryDeleteError(null);
              }}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={categoryDeleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                if (categoryDeleteTarget) {
                  categoryDeleteMutation.mutate(categoryDeleteTarget.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {categoryDeleteTarget ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                确认删除文章分类「{categoryDeleteTarget.name}」吗？
                {typeof categoryDeleteTarget.article_count === 'number' &&
                categoryDeleteTarget.article_count > 0 ? (
                  <> 该分类下当前关联 {categoryDeleteTarget.article_count} 篇文章。</>
                ) : null}
              </span>
            </div>
            {categoryDeleteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{categoryDeleteError}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default ContentPage;
