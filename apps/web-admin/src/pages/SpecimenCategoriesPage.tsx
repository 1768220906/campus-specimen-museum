import { useEffect, useState, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  FolderTree,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type CreateSpecimenCategoryPayload,
  type SpecimenCategory,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import { formatNumber } from '../lib/utils';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';

interface CategoryFormState {
  name: string;
  code: string;
  description: string;
  sort_order: string;
  is_enabled: boolean;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: '',
  code: '',
  description: '',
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

export function SpecimenCategoriesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SpecimenCategory | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<SpecimenCategory | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canCreate = hasPermission('specimen_category.create');
  const canUpdate = hasPermission('specimen_category.update');
  const canDelete = hasPermission('specimen_category.delete');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  const listQuery = useQuery({
    queryKey: ['admin', 'specimen-categories', 'list', { page, pageSize, keyword }],
    queryFn: () =>
      adminApi.specimenCategories.list({
        page,
        page_size: pageSize,
        keyword: keyword || undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const invalidateCategories = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'specimen-categories'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: CreateSpecimenCategoryPayload = {
        name: form.name.trim(),
        code: form.code.trim(),
        description: form.description.trim(),
        sort_order: Number(form.sort_order),
        is_enabled: form.is_enabled,
      };
      if (editing) {
        return adminApi.specimenCategories.update(editing.id, payload);
      }
      return adminApi.specimenCategories.create(payload);
    },
    onSuccess: () => {
      toast.success(editing ? '分类已更新' : '分类已创建');
      setModalOpen(false);
      setEditing(null);
      invalidateCategories();
    },
    onError: (error) => {
      setFormErrors((prev) => ({ ...prev, ...mapApiFieldErrors(error) }));
      toast.error('保存失败', getApiErrorMessage(error));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (category: SpecimenCategory) =>
      adminApi.specimenCategories.update(category.id, {
        is_enabled: !category.is_enabled,
      }),
    onSuccess: (_result, category) => {
      toast.success(category.is_enabled ? '分类已停用' : '分类已启用');
      invalidateCategories();
    },
    onError: (error) => {
      toast.error('状态更新失败', getApiErrorMessage(error));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.specimenCategories.remove(id),
    onSuccess: () => {
      toast.success('分类已删除');
      setDeleteTarget(null);
      setDeleteError(null);
      if (listQuery.data && listQuery.data.items.length === 1 && page > 1) {
        setPage(page - 1);
      }
      invalidateCategories();
    },
    onError: (error) => {
      const message =
        error instanceof ApiError && error.code === 40901
          ? '该分类下仍有关联标本，无法删除。请先调整或删除关联标本后再试。'
          : getApiErrorMessage(error, '删除分类失败');
      setDeleteError(message);
      toast.error('删除失败', message);
    },
  });

  const openCreateModal = () => {
    setEditing(null);
    setForm(EMPTY_CATEGORY_FORM);
    setFormErrors({});
    setModalOpen(true);
  };

  const openEditModal = (category: SpecimenCategory) => {
    setEditing(category);
    setForm({
      name: category.name,
      code: category.code,
      description: category.description ?? '',
      sort_order: String(category.sort_order ?? 0),
      is_enabled: category.is_enabled,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saveMutation.isPending) {
      return;
    }
    setModalOpen(false);
    setEditing(null);
    setFormErrors({});
  };

  const updateField = <K extends keyof CategoryFormState>(
    key: K,
    value: CategoryFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormErrors((prev) => {
      if (!(key in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (!form.name.trim()) {
      errors.name = '请输入分类名称';
    }
    if (!form.code.trim()) {
      errors.code = '请输入分类编码';
    }
    const sortOrder = Number(form.sort_order);
    if (form.sort_order.trim() === '' || !Number.isInteger(sortOrder) || sortOrder < 0) {
      errors.sort_order = '排序值需为非负整数';
    }
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    saveMutation.mutate();
  };

  const data = listQuery.data;
  const items = data?.items ?? [];
  const pagination = data?.pagination;
  const isForbidden = listQuery.error instanceof ApiError && listQuery.error.isForbidden;

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Specimen Taxonomy · 标本分类
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            标本分类管理
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            维护馆藏标本的门类划分、分类编码与展示排序。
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
          {canCreate ? (
            <Button
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={openCreateModal}
            >
              新建分类
            </Button>
          ) : null}
        </div>
      </section>

      {/* Search */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="搜索分类"
              leftIcon={Search}
              placeholder="输入分类名称或分类编码"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              containerClassName="md:col-span-2"
            />
            <div className="flex items-end justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setKeywordInput('');
                  setKeyword('');
                  setPage(1);
                }}
              >
                重置筛选
              </Button>
            </div>
          </div>
          <p className="numeric-tabular text-xs text-muted-foreground">
            共 {formatNumber(pagination?.total ?? 0)} 个标本分类
          </p>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {listQuery.isPending ? (
          <LoadingState
            className="rounded-none border-0 shadow-none"
            title="正在加载标本分类…"
            description="正在获取分类列表与关联标本数量。"
          />
        ) : listQuery.isError ? (
          isForbidden ? (
            <ForbiddenState
              className="rounded-none border-0 shadow-none"
              description="当前账号无权查看标本分类，请联系超级管理员开通相关权限。"
            />
          ) : (
            <ErrorState
              className="rounded-none border-0 shadow-none"
              description={getApiErrorMessage(listQuery.error, '标本分类加载失败，请稍后重试。')}
              onRetry={() => void listQuery.refetch()}
            />
          )
        ) : items.length === 0 ? (
          <EmptyState
            className="rounded-none border-0 shadow-none"
            title="暂无标本分类"
            description={
              keyword
                ? '当前搜索条件下没有匹配的标本分类。'
                : '还没有创建标本分类，创建后即可用于标本归档。'
            }
            action={
              canCreate ? (
                <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateModal}>
                  新建分类
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                    <th className="px-4 py-3 font-medium">分类名称</th>
                    <th className="px-4 py-3 font-medium">分类编码</th>
                    <th className="px-4 py-3 font-medium">分类描述</th>
                    <th className="px-4 py-3 font-medium">排序</th>
                    <th className="px-4 py-3 font-medium">标本数量</th>
                    <th className="px-4 py-3 font-medium">状态</th>
                    <th className="px-4 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((category) => {
                    const toggling =
                      toggleMutation.isPending && toggleMutation.variables?.id === category.id;
                    return (
                      <tr
                        key={category.id}
                        className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                              <FolderTree className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="font-medium text-foreground">{category.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs text-foreground">
                            {category.code}
                          </span>
                        </td>
                        <td className="max-w-[280px] px-4 py-3 text-xs leading-5 text-muted-foreground">
                          <span className="line-clamp-2">{category.description || '—'}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="numeric-tabular font-mono text-xs text-foreground">
                            {formatNumber(category.sort_order)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="numeric-tabular font-mono text-xs text-foreground">
                            {formatNumber(category.specimen_count ?? 0)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={category.is_enabled ? 'success' : 'neutral'}
                            size="sm"
                            dot
                          >
                            {category.is_enabled ? '启用' : '停用'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {canUpdate ? (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => openEditModal(category)}
                                >
                                  编辑
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  loading={toggling}
                                  leftIcon={
                                    category.is_enabled ? (
                                      <PowerOff className="h-3.5 w-3.5" />
                                    ) : (
                                      <Power className="h-3.5 w-3.5" />
                                    )
                                  }
                                  onClick={() => toggleMutation.mutate(category)}
                                >
                                  {category.is_enabled ? '停用' : '启用'}
                                </Button>
                              </>
                            ) : null}
                            {canDelete ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:bg-destructive-container"
                                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleteTarget(category);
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

      {/* Create / Edit modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? '编辑标本分类' : '新建标本分类'}
        description={
          editing
            ? '修改分类名称、编码、描述与排序信息。'
            : '创建新的标本分类，用于馆藏标本归档。'
        }
        size="md"
        dismissible={!saveMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={saveMutation.isPending}
              onClick={closeModal}
            >
              取消
            </Button>
            <Button
              type="submit"
              form="specimen-category-form"
              loading={saveMutation.isPending}
            >
              {editing ? '保存修改' : '创建分类'}
            </Button>
          </>
        }
      >
        <form
          id="specimen-category-form"
          onSubmit={handleSave}
          noValidate
          className="flex flex-col gap-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="分类名称"
              required
              value={form.name}
              placeholder="例如 哺乳动物"
              error={formErrors.name}
              onChange={(event) => updateField('name', event.target.value)}
            />
            <Input
              label="分类编码"
              required
              value={form.code}
              placeholder="例如 mammals"
              hint="馆内唯一编码，建议使用英文或拼音"
              error={formErrors.code}
              onChange={(event) => updateField('code', event.target.value)}
            />
          </div>
          <Textarea
            label="分类描述"
            rows={3}
            value={form.description}
            placeholder="简要描述该分类的涵盖范围"
            error={formErrors.description}
            onChange={(event) => updateField('description', event.target.value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="排序值"
              type="number"
              min={0}
              step={1}
              value={form.sort_order}
              hint="数值越小越靠前"
              error={formErrors.sort_order}
              onChange={(event) => updateField('sort_order', event.target.value)}
            />
            <label className="flex items-start gap-2.5 self-start rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 sm:mt-6">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
                checked={form.is_enabled}
                onChange={(event) => updateField('is_enabled', event.target.checked)}
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">启用分类</span>
                <span className="text-xs leading-[18px] text-muted-foreground">
                  停用后新建标本时不可选择该分类
                </span>
              </span>
            </label>
          </div>
        </form>
      </Modal>

      {/* Delete confirm modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteMutation.isPending) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title="确认删除标本分类"
        description="删除后该分类将不可再用于标本归档。"
        size="sm"
        dismissible={!deleteMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={deleteMutation.isPending}
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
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
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                确认删除分类「{deleteTarget.name}」（
                <span className="font-mono">{deleteTarget.code}</span>
                ）吗？
                {typeof deleteTarget.specimen_count === 'number' &&
                deleteTarget.specimen_count > 0 ? (
                  <> 该分类下当前关联 {deleteTarget.specimen_count} 件标本。</>
                ) : null}
              </span>
            </div>
            {deleteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{deleteError}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default SpecimenCategoriesPage;
