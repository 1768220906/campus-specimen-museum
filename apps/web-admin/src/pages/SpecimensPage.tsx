import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  EyeOff,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type DisplayStatus,
  type SpecimenListItem,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { formatNumber, resolveMediaUrl } from '../lib/utils';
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

const DISPLAY_STATUS_META: Record<DisplayStatus, { label: string; variant: BadgeVariant }> = {
  published: { label: '已发布', variant: 'success' },
  draft: { label: '草稿', variant: 'warning' },
  offline: { label: '已下线', variant: 'neutral' },
};

type StatusFilter = 'all' | DisplayStatus;

export function SpecimensPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [displayStatus, setDisplayStatus] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [deleteTarget, setDeleteTarget] = useState<SpecimenListItem | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'specimen-categories', 'options'],
    queryFn: () => adminApi.specimenCategories.list({ page: 1, page_size: 100 }),
    staleTime: 60_000,
  });

  const listQuery = useQuery({
    queryKey: [
      'admin',
      'specimens',
      'list',
      { page, pageSize, keyword, categoryId, displayStatus },
    ],
    queryFn: () =>
      adminApi.specimens.list({
        page,
        page_size: pageSize,
        keyword: keyword || undefined,
        category_id: categoryId ? Number(categoryId) : undefined,
        display_status: displayStatus === 'all' ? undefined : displayStatus,
      }),
    placeholderData: keepPreviousData,
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: number; next: DisplayStatus }) =>
      adminApi.specimens.updateStatus(id, { display_status: next }),
    onSuccess: (_result, variables) => {
      toast.success(
        variables.next === 'published' ? '标本已发布' : '标本已下线',
        variables.next === 'published'
          ? '该标本将在小程序端展示。'
          : '该标本已从展示列表下线。',
      );
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
    onError: (error) => {
      toast.error('状态更新失败', getApiErrorMessage(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.specimens.remove(id),
    onSuccess: () => {
      toast.success('标本已删除', '标本档案已软删除，历史业务记录已保留。');
      setDeleteTarget(null);
      if (listQuery.data && listQuery.data.items.length === 1 && page > 1) {
        setPage(page - 1);
      }
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
    onError: (error) => {
      toast.error('删除失败', getApiErrorMessage(error));
    },
  });

  const resetFilters = () => {
    setKeywordInput('');
    setKeyword('');
    setCategoryId('');
    setDisplayStatus('all');
    setPage(1);
  };

  const data = listQuery.data;
  const summary = data?.summary;
  const items = data?.items ?? [];
  const pagination = data?.pagination;
  const categories = categoriesQuery.data?.items ?? [];

  const isForbidden = listQuery.error instanceof ApiError && listQuery.error.isForbidden;

  return (
    <div className="flex flex-col gap-6">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Specimen Archive · 标本档案
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            标本管理
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            维护馆藏标本基础档案、展示状态与可借属性；图片与库存请在编辑页维护。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            loading={listQuery.isFetching}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void listQuery.refetch()}
          >
            刷新列表
          </Button>
          {hasPermission('specimen.create') ? (
            <Link
              to="/specimens/new"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-card transition-state hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              录入新标本
            </Link>
          ) : null}
        </div>
      </section>

      {/* Summary */}
      {summary ? (
        <section
          aria-label="标本状态汇总"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {[
            { label: '标本总数', value: summary.total, tone: 'text-foreground' },
            { label: '已发布', value: summary.published, tone: 'text-success' },
            { label: '草稿', value: summary.draft, tone: 'text-warning' },
            { label: '已下线', value: summary.offline, tone: 'text-muted-foreground' },
          ].map((item) => (
            <Card key={item.label} className="p-4">
              <p className="text-xs font-medium leading-5 text-muted-foreground">{item.label}</p>
              <p
                className={`numeric-tabular mt-1.5 font-mono text-2xl font-semibold leading-8 ${item.tone}`}
              >
                {formatNumber(item.value)}
              </p>
            </Card>
          ))}
        </section>
      ) : null}

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Input
              label="搜索标本"
              leftIcon={Search}
              placeholder="输入标本名称、拉丁名或标本编码"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              containerClassName="xl:col-span-2"
            />
            <Select
              label="标本分类"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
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
              label="展示状态"
              value={displayStatus}
              onChange={(event) => {
                setDisplayStatus(event.target.value as StatusFilter);
                setPage(1);
              }}
            >
              <option value="all">全部状态</option>
              <option value="published">已发布</option>
              <option value="draft">草稿</option>
              <option value="offline">已下线</option>
            </Select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="numeric-tabular">
              当前筛选共 {formatNumber(pagination?.total ?? 0)} 件标本
            </span>
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              重置筛选
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {listQuery.isPending ? (
          <LoadingState
            className="rounded-none border-0 shadow-none"
            title="正在加载标本列表…"
            description="正在获取馆藏标本档案与库存摘要。"
          />
        ) : listQuery.isError ? (
          isForbidden ? (
            <ForbiddenState
              className="rounded-none border-0 shadow-none"
              description="当前账号无权查看标本档案，请联系超级管理员开通 specimen.view 权限。"
            />
          ) : (
            <ErrorState
              className="rounded-none border-0 shadow-none"
              description={getApiErrorMessage(listQuery.error, '标本列表加载失败，请稍后重试。')}
              onRetry={() => void listQuery.refetch()}
            />
          )
        ) : items.length === 0 ? (
          <EmptyState
            className="rounded-none border-0 shadow-none"
            title="暂无标本数据"
            description="当前筛选条件下没有匹配的标本档案。"
            action={
              hasPermission('specimen.create') ? (
                <Link
                  to="/specimens/new"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-card transition-state hover:bg-primary-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  录入新标本
                </Link>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-left text-sm">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">封面</th>
                    <th className="px-4 py-3 font-medium">标本名称</th>
                    <th className="px-4 py-3 font-medium">标本编码</th>
                    <th className="px-4 py-3 font-medium">分类</th>
                    <th className="px-4 py-3 font-medium">存放位置</th>
                    <th className="px-4 py-3 font-medium">可借 / 总数</th>
                    <th className="px-4 py-3 font-medium">展示状态</th>
                    <th className="px-4 py-3 font-medium">借用</th>
                    <th className="px-4 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const statusMeta =
                      DISPLAY_STATUS_META[item.display_status] ?? {
                        label: item.display_status_label ?? item.display_status,
                        variant: 'neutral' as BadgeVariant,
                      };
                    const coverUrl = resolveMediaUrl(item.cover_url);
                    const isPublished = item.display_status === 'published';
                    const statusUpdating =
                      statusMutation.isPending && statusMutation.variables?.id === item.id;

                    return (
                      <tr
                        key={item.id}
                        className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                      >
                        <td className="px-4 py-3">
                          <div className="h-12 w-12 overflow-hidden rounded-md border border-outline-variant bg-surface-container">
                            {coverUrl ? (
                              <img
                                src={coverUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-outline">
                                <ImageIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="max-w-[220px] px-4 py-3">
                          <p className="truncate font-medium text-foreground">{item.name}</p>
                          {item.scientific_name ? (
                            <p className="truncate text-xs italic text-muted-foreground">
                              {item.scientific_name}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs text-foreground">
                            {item.specimen_code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-foreground">
                          {item.category_name ?? '—'}
                        </td>
                        <td className="max-w-[160px] truncate px-4 py-3 text-xs text-muted-foreground">
                          {item.storage_location || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span className="numeric-tabular font-mono text-xs">
                            <span className="font-semibold text-foreground">
                              {formatNumber(item.available_quantity)}
                            </span>
                            <span className="text-muted-foreground">
                              {' '}
                              / {formatNumber(item.total_quantity)}
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={statusMeta.variant} size="sm" dot>
                            {item.display_status_label ?? statusMeta.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          {item.allow_borrow ? (
                            <Badge variant="primary" size="sm">
                              可借用
                            </Badge>
                          ) : (
                            <Badge variant="outline" size="sm">
                              不可借用
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {hasPermission('specimen.update') ? (
                              <Link
                                to={`/specimens/${item.id}/edit`}
                                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-card px-2.5 text-xs font-medium text-foreground shadow-card transition-state hover:bg-surface-low"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                编辑
                              </Link>
                            ) : null}
                            {hasPermission('specimen.status') ? (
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
                                  statusMutation.mutate({
                                    id: item.id,
                                    next: isPublished ? 'offline' : 'published',
                                  })
                                }
                              >
                                {isPublished ? '下线' : '发布'}
                              </Button>
                            ) : null}
                            {hasPermission('specimen.delete') ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:bg-destructive-container"
                                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => setDeleteTarget(item)}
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

            {pagination ? (
              <Pagination
                page={page}
                pageSize={pageSize}
                total={pagination.total}
                totalPages={pagination.total_pages}
                onChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            ) : null}
          </>
        )}
      </Card>

      {/* Soft delete confirm modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
        title="确认删除标本"
        description="删除后该标本将不再出现在列表中，历史业务记录仍会保留。"
        size="sm"
        dismissible={!deleteMutation.isPending}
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
                if (deleteTarget) {
                  deleteMutation.mutate(deleteTarget.id);
                }
              }}
            >
              确认删除
            </Button>
          </>
        }
      >
        {deleteTarget ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              确认删除标本「{deleteTarget.name}」（
              <span className="font-mono">{deleteTarget.specimen_code}</span>
              ）吗？该操作不可撤销。
            </span>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default SpecimensPage;
