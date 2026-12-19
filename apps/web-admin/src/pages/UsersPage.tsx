import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  History,
  KeyRound,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  adminApi,
  type AccountStatus,
  type AdminUserItem,
  type AdminUserListParams,
  type CreateAdminUserPayload,
  type MiniUserItem,
  type MiniUserListParams,
  type OperationLogListParams,
  type OperationLogItem,
  type ResetPasswordPayload,
  type RoleItem,
  type UpdateAdminUserPayload,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { cn, formatDateTime } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';

/* ==================================================================
 * Shared helpers
 * ================================================================== */

type UsersTab = 'mini_users' | 'admin_users' | 'operation_logs';
type OperationLogQueryParams = OperationLogListParams & { actor_account?: string };

const IDENTITY_LABELS: Record<string, string> = {
  student: '学生',
  teacher: '教师',
  other_campus: '其他校园人员',
};

const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{8,20}$/;
const PASSWORD_HINT = '8～20 位，仅限字母与数字，且至少同时包含字母和数字';

const ROLE_LINK_CLASS =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md border border-outline-variant bg-card px-3.5 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const EVENT_TYPE_LABELS: Record<string, string> = {
  business_operation: '业务操作',
  login_success: '登录成功',
  login_failed: '登录失败',
  logout: '退出登录',
};

const EVENT_TYPE_OPTIONS = [
  { value: 'business_operation', label: '业务操作（business_operation）' },
  { value: 'login_success', label: '登录成功（login_success）' },
  { value: 'login_failed', label: '登录失败（login_failed）' },
  { value: 'logout', label: '退出登录（logout）' },
];

const MODULE_OPTIONS = [
  { value: 'auth', label: 'auth · 认证登录' },
  { value: 'user', label: 'user · 小程序用户' },
  { value: 'admin_user', label: 'admin_user · 后台管理员' },
  { value: 'role', label: 'role · 角色权限' },
  { value: 'specimen', label: 'specimen · 标本档案' },
  { value: 'specimen_category', label: 'specimen_category · 标本分类' },
  { value: 'inventory', label: 'inventory · 标本库存' },
  { value: 'visit_reservation', label: 'visit_reservation · 参观预约' },
  { value: 'visit_time_slot', label: 'visit_time_slot · 参观时段' },
  { value: 'visit_closed_date', label: 'visit_closed_date · 闭馆日期' },
  { value: 'borrowing', label: 'borrowing · 标本借用' },
  { value: 'article', label: 'article · 科普文章' },
  { value: 'article_category', label: 'article_category · 文章分类' },
  { value: 'activity', label: 'activity · 科普活动' },
  { value: 'activity_registration', label: 'activity_registration · 活动报名' },
  { value: 'announcement', label: 'announcement · 公告通知' },
  { value: 'banner', label: 'banner · 首页轮播' },
  { value: 'system_setting', label: 'system_setting · 系统设置' },
];

function getIdentityLabel(item: {
  identity_type?: string | null;
  identity_type_label?: string | null;
}): string {
  if (item.identity_type === 'other_campus') return '其他校园人员';
  if (item.identity_type_label) return item.identity_type_label;
  if (item.identity_type) return IDENTITY_LABELS[item.identity_type] ?? item.identity_type;
  return '—';
}

function maskPhone(phone?: string | null): string {
  if (!phone) return '—';
  const value = phone.trim();
  if (!value) return '—';
  if (value.includes('*')) return value;
  if (value.length >= 7) return `${value.slice(0, 3)}****${value.slice(-4)}`;
  return value;
}

function accountStatusMeta(status: AccountStatus): {
  label: string;
  variant: BadgeVariant;
} {
  if (status === 'active') {
    return { label: '正常', variant: 'success' };
  }
  return { label: '已禁用', variant: 'danger' };
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === 40909) {
      return (
        error.message?.trim() ||
        '必须至少保留一名启用状态的超级管理员，无法执行该操作'
      );
    }
    const fieldErrors = error.fieldErrors;
    if (fieldErrors) {
      const first = Object.values(fieldErrors)
        .flat()
        .find((message) => Boolean(message));
      if (first) return first;
    }
    return error.message?.trim() || fallback;
  }
  return getApiErrorMessage(error, fallback);
}

function getFieldErrors(error: unknown): Record<string, string> {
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

function eventTypeLabel(eventType?: string | null): string {
  if (!eventType) return '—';
  return EVENT_TYPE_LABELS[eventType] ?? eventType;
}

function eventTypeBadgeVariant(eventType?: string | null): BadgeVariant {
  switch (eventType) {
    case 'business_operation':
      return 'primary';
    case 'login_success':
      return 'success';
    case 'login_failed':
      return 'danger';
    case 'logout':
      return 'neutral';
    default:
      return 'neutral';
  }
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return '无变更详情';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '无变更详情';
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return trimmed;
    }
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/* ==================================================================
 * Small presentational pieces
 * ================================================================== */

function FormErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
    >
      {message}
    </div>
  );
}

function DetailItem({
  label,
  value,
  mono = false,
  className,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          'break-words text-sm leading-5 text-foreground',
          mono && 'font-mono text-xs',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function RoleCheckboxGroup({
  roles,
  selectedIds,
  onChange,
  disabled = false,
  error,
}: {
  roles: RoleItem[];
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  disabled?: boolean;
  error?: string;
}) {
  const toggle = (id: number) => {
    if (disabled) return;
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((value) => value !== id)
        : [...selectedIds, id],
    );
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs font-medium text-foreground">
        分配角色
        <span className="ml-0.5 text-destructive" aria-hidden="true">
          *
        </span>
      </legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {roles.map((role) => {
          const checked = selectedIds.includes(role.id);
          return (
            <label
              key={role.id}
              className={cn(
                'flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 transition-state',
                checked
                  ? 'border-primary/50 bg-primary/5'
                  : 'border-outline-variant bg-surface-low hover:border-primary/40',
                disabled && 'cursor-not-allowed opacity-60',
              )}
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-outline-variant text-primary focus:ring-2 focus:ring-primary/20"
                checked={checked}
                onChange={() => toggle(role.id)}
                disabled={disabled}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">
                  {role.name}
                </span>
                <span className="block truncate font-mono text-[11px] text-muted-foreground">
                  {role.code}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function RolesStateBlock({
  roles,
  loading,
  error,
  onRetry,
  selectedIds,
  onChange,
  disabled,
  fieldError,
}: {
  roles: RoleItem[];
  loading: boolean;
  error: string;
  onRetry: () => void;
  selectedIds: number[];
  onChange: (nextIds: number[]) => void;
  disabled?: boolean;
  fieldError?: string;
}) {
  if (loading) {
    return (
      <LoadingState
        compact
        title="正在加载角色列表…"
        description="正在获取可分配的后台角色。"
      />
    );
  }
  if (error) {
    return (
      <ErrorState
        compact
        title="角色列表加载失败"
        description={error}
        onRetry={onRetry}
      />
    );
  }
  if (roles.length === 0) {
    return (
      <EmptyState
        compact
        title="暂无可分配角色"
        description="请先在角色与权限配置中确认后台角色数据。"
      />
    );
  }
  return (
    <RoleCheckboxGroup
      roles={roles}
      selectedIds={selectedIds}
      onChange={onChange}
      disabled={disabled}
      error={fieldError}
    />
  );
}

/* ==================================================================
 * Status confirmation modal (shared by mini users & admin users)
 * ================================================================== */

function StatusConfirmModal({
  target,
  scopeLabel,
  note,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  target: {
    name: string;
    account?: string;
    nextStatus: AccountStatus;
  };
  scopeLabel: string;
  note?: string;
  pending: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const disabling = target.nextStatus === 'disabled';

  return (
    <Modal
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      dismissible={!pending}
      size="sm"
      title={disabling ? `确认禁用${scopeLabel}` : `确认启用${scopeLabel}`}
      description={`${target.name}${target.account ? `（${target.account}）` : ''}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button
            variant={disabling ? 'danger' : 'primary'}
            loading={pending}
            onClick={onConfirm}
          >
            {disabling ? '确认禁用' : '确认启用'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-md border border-outline-variant bg-surface-low px-3 py-3">
          <span
            className={cn(
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
              disabling
                ? 'bg-destructive-container text-destructive'
                : 'bg-success-container text-success',
            )}
            aria-hidden="true"
          >
            {disabling ? (
              <Ban className="h-4 w-4" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-medium text-foreground">
              {disabling ? '禁用后该账号将无法继续登录，已登录会话会立即失效。' : '启用后该账号可重新登录并恢复对应权限。'}
            </p>
            {note ? (
              <p className="text-xs leading-5 text-muted-foreground">{note}</p>
            ) : null}
          </div>
        </div>
        <FormErrorBanner message={error} />
      </div>
    </Modal>
  );
}

/* ==================================================================
 * Tab 1: Mini program registered users
 * ================================================================== */

function MiniUsersTab({ canStatus }: { canStatus: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [keywordInput, setKeywordInput] = useState('');
  const [statusInput, setStatusInput] = useState<'' | AccountStatus>('');
  const [applied, setApplied] = useState<{ keyword: string; status: '' | AccountStatus }>({
    keyword: '',
    status: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusTarget, setStatusTarget] = useState<{
    item: MiniUserItem;
    nextStatus: AccountStatus;
  } | null>(null);
  const [statusError, setStatusError] = useState('');

  const params = useMemo<MiniUserListParams>(() => {
    const next: MiniUserListParams = { page, page_size: pageSize };
    if (applied.keyword) next.keyword = applied.keyword;
    if (applied.status) next.status = applied.status;
    return next;
  }, [applied, page, pageSize]);

  const usersQuery = useQuery({
    queryKey: ['admin', 'mini-users', 'list', params],
    queryFn: () => adminApi.users.list(params),
    placeholderData: (previous) => previous,
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: number; name: string; status: AccountStatus }) =>
      adminApi.users.updateStatus(vars.id, { status: vars.status }),
    onSuccess: (result, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'mini-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      const revoked = result.tokens_revoked ? `，已撤销 ${result.tokens_revoked} 个登录会话` : '';
      toast.success(
        result.status === 'disabled' ? '用户账号已禁用' : '用户账号已启用',
        vars.status === 'disabled'
          ? `${vars.name} 已禁用${revoked}`
          : `${vars.name} 已恢复启用`,
      );
      setStatusTarget(null);
      setStatusError('');
    },
    onError: (error) => {
      setStatusError(getErrorMessage(error, '更新用户状态失败，请稍后重试'));
    },
  });

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setApplied({ keyword: keywordInput.trim(), status: statusInput });
    setPage(1);
  };

  const handleReset = () => {
    setKeywordInput('');
    setStatusInput('');
    setApplied({ keyword: '', status: '' });
    setPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  const openStatusModal = (item: MiniUserItem, nextStatus: AccountStatus) => {
    setStatusError('');
    setStatusTarget({ item, nextStatus });
  };

  const items = usersQuery.data?.items ?? [];
  const pagination = usersQuery.data?.pagination;
  const refreshing = usersQuery.isFetching && !usersQuery.isPending;

  return (
    <>
      <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_minmax(160px,1fr)_auto]"
          onSubmit={handleSearch}
          noValidate
        >
          <Input
            label="关键词"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            placeholder="真实姓名 / 手机号 / 学号工号"
            leftIcon={Search}
            maxLength={100}
            containerClassName="justify-end"
          />
          <Select
            label="账号状态"
            value={statusInput}
            onChange={(event) =>
              setStatusInput(event.target.value as '' | AccountStatus)
            }
            containerClassName="justify-end"
          >
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已禁用</option>
          </Select>
          <div className="flex items-end gap-2">
            <Button type="submit" leftIcon={<Search className="h-4 w-4" />}>
              查询
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={handleReset}
            >
              重置
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              loading={refreshing}
              onClick={() => void usersQuery.refetch()}
              aria-label="刷新小程序注册用户列表"
            />
          </div>
        </form>
      </div>

      {usersQuery.isPending ? (
        <div className="p-4 sm:p-6">
          <LoadingState
            compact
            title="正在加载小程序注册用户…"
            description="正在获取校园用户注册档案。"
          />
        </div>
      ) : usersQuery.isError ? (
        usersQuery.error instanceof ApiError && usersQuery.error.isForbidden ? (
          <div className="p-4 sm:p-6">
            <ForbiddenState description="当前账号无权查看小程序注册用户，请联系超级管理员开通 user.view 权限。" />
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            <ErrorState
              description={getErrorMessage(
                usersQuery.error,
                '小程序注册用户列表加载失败，请稍后重试。',
              )}
              onRetry={() => void usersQuery.refetch()}
            />
          </div>
        )
      ) : items.length === 0 ? (
        <div className="p-4 sm:p-6">
          <EmptyState
            title="暂无符合条件的小程序注册用户"
            description="可以调整账号状态、更换关键词后重新查询。"
            action={
              <Button variant="outline" size="sm" onClick={handleReset}>
                清空筛选条件
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                    昵称
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    真实姓名
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    身份类型
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    手机号
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    状态
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    注册时间
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70">
                {items.map((item) => {
                  const meta = accountStatusMeta(item.status);
                  return (
                    <tr
                      key={item.id}
                      className="align-top transition-state hover:bg-surface-low/60"
                    >
                      <td className="px-4 py-3.5 sm:px-6">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-container text-xs font-semibold text-foreground"
                            aria-hidden="true"
                          >
                            {(item.nickname || item.real_name || '用').slice(0, 1)}
                          </span>
                          <span className="font-medium text-foreground">
                            {item.nickname || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">
                            {item.real_name || '—'}
                          </span>
                          {item.college ? (
                            <span className="text-[11px] text-muted-foreground">
                              {item.college}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="primary" size="sm">
                          {getIdentityLabel(item)}
                        </Badge>
                      </td>
                      <td className="numeric-tabular px-4 py-3.5 font-mono text-xs text-muted-foreground">
                        {maskPhone(item.phone)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={meta.variant} size="sm" dot>
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="numeric-tabular px-4 py-3.5 text-xs text-muted-foreground">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="px-4 py-3.5 sm:px-6">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Link
                            to={`/users/${item.id}`}
                            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-card px-3 text-xs font-medium text-foreground shadow-card transition-state hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            详情
                          </Link>
                          {canStatus ? (
                            item.status === 'active' ? (
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Ban className="h-3.5 w-3.5" />}
                                onClick={() => openStatusModal(item, 'disabled')}
                              >
                                禁用
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                onClick={() => openStatusModal(item, 'active')}
                              >
                                启用
                              </Button>
                            )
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
              page={pagination.page}
              pageSize={pagination.page_size}
              total={pagination.total}
              totalPages={pagination.total_pages}
              onChange={setPage}
              onPageSizeChange={handlePageSizeChange}
            />
          ) : null}
        </>
      )}

      {statusTarget ? (
        <StatusConfirmModal
          target={{
            name: statusTarget.item.real_name || statusTarget.item.nickname || `用户 #${statusTarget.item.id}`,
            account: statusTarget.item.nickname ?? undefined,
            nextStatus: statusTarget.nextStatus,
          }}
          scopeLabel="小程序用户"
          note="禁用后该用户将无法登录小程序，已登录会话将被撤销；历史预约、借用与报名记录不会删除。"
          pending={statusMutation.isPending}
          error={statusError}
          onClose={() => {
            if (!statusMutation.isPending) {
              setStatusTarget(null);
              setStatusError('');
            }
          }}
          onConfirm={() => {
            if (!statusTarget) return;
            setStatusError('');
            statusMutation.mutate({
              id: statusTarget.item.id,
              name: statusTarget.item.real_name || statusTarget.item.nickname || `用户 #${statusTarget.item.id}`,
              status: statusTarget.nextStatus,
            });
          }}
        />
      ) : null}
    </>
  );
}

/* ==================================================================
 * Admin user modals
 * ================================================================== */

function CreateAdminUserModal({
  roles,
  rolesLoading,
  rolesError,
  onRetryRoles,
  onClose,
}: {
  roles: RoleItem[];
  rolesLoading: boolean;
  rolesError: string;
  onRetryRoles: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { refreshMe } = useAuth();

  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: CreateAdminUserPayload) =>
      adminApi.rbac.createAdminUser(payload),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'rbac', 'roles-list'] });
      setPassword('');
      toast.success(
        '后台管理员创建成功',
        `已创建管理员账号 ${result.username}，首次登录须修改初始密码。`,
      );
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 40909) {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'rbac', 'roles-list'] });
        void refreshMe().catch(() => undefined);
      }
      setFieldErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error, '新增管理员失败，请稍后重试'));
    },
  });

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedUsername = username.trim();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedUsername) {
      nextErrors.username = '请输入登录账号';
    } else if (trimmedUsername.length > 64) {
      nextErrors.username = '登录账号不能超过 64 个字符';
    }
    if (!trimmedName) {
      nextErrors.name = '请输入管理员姓名';
    } else if (trimmedName.length > 50) {
      nextErrors.name = '管理员姓名不能超过 50 个字符';
    }
    if (!password) {
      nextErrors.password = '请输入初始密码';
    } else if (!PASSWORD_PATTERN.test(password)) {
      nextErrors.password = `初始密码格式不正确：${PASSWORD_HINT}`;
    }
    if (trimmedPhone.length > 20) {
      nextErrors.phone = '手机号不能超过 20 个字符';
    }
    if (selectedRoleIds.length === 0) {
      nextErrors.role_ids = '请至少选择一个角色';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    mutation.mutate({
      username: trimmedUsername,
      name: trimmedName,
      password,
      phone: trimmedPhone || undefined,
      role_ids: selectedRoleIds,
    });
  };

  const pending = mutation.isPending;

  return (
    <Modal
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      dismissible={!pending}
      size="lg"
      title="新增后台管理员"
      description="仅超级管理员可创建后台管理员账号；新账号首次登录须修改初始密码。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="create-admin-user-form"
            loading={pending}
          >
            确认创建
          </Button>
        </>
      }
    >
      <form
        id="create-admin-user-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        <FormErrorBanner message={formError} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="登录账号"
            required
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              clearFieldError('username');
            }}
            placeholder="请输入后台登录账号"
            maxLength={64}
            autoComplete="off"
            error={fieldErrors.username}
            disabled={pending}
          />
          <Input
            label="管理员姓名"
            required
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearFieldError('name');
            }}
            placeholder="请输入真实姓名"
            maxLength={50}
            autoComplete="off"
            error={fieldErrors.name}
            disabled={pending}
          />
          <Input
            label="初始密码"
            type="password"
            required
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError('password');
            }}
            placeholder="请输入初始密码"
            maxLength={20}
            autoComplete="new-password"
            hint={PASSWORD_HINT}
            error={fieldErrors.password}
            disabled={pending}
          />
          <Input
            label="手机号（选填）"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              clearFieldError('phone');
            }}
            placeholder="请输入手机号"
            maxLength={20}
            error={fieldErrors.phone}
            disabled={pending}
          />
        </div>
        <RolesStateBlock
          roles={roles}
          loading={rolesLoading}
          error={rolesError}
          onRetry={onRetryRoles}
          selectedIds={selectedRoleIds}
          onChange={(nextIds) => {
            setSelectedRoleIds(nextIds);
            clearFieldError('role_ids');
          }}
          disabled={pending}
          fieldError={fieldErrors.role_ids}
        />
      </form>
    </Modal>
  );
}

function EditAdminUserModal({
  item,
  onClose,
}: {
  item: AdminUserItem;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { refreshMe } = useAuth();

  const [username, setUsername] = useState(item.username);
  const [name, setName] = useState(item.name);
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: UpdateAdminUserPayload) =>
      adminApi.rbac.updateAdminUser(item.id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
      toast.success('管理员信息已更新', `${name.trim() || item.name}（${username.trim() || item.username}）`);
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 40909) {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
        void refreshMe().catch(() => undefined);
      }
      setFieldErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error, '更新管理员信息失败，请稍后重试'));
    },
  });

  const clearFieldError = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedUsername = username.trim();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedUsername) {
      nextErrors.username = '请输入登录账号';
    } else if (trimmedUsername.length > 64) {
      nextErrors.username = '登录账号不能超过 64 个字符';
    }
    if (!trimmedName) {
      nextErrors.name = '请输入管理员姓名';
    } else if (trimmedName.length > 50) {
      nextErrors.name = '管理员姓名不能超过 50 个字符';
    }
    if (trimmedPhone.length > 20) {
      nextErrors.phone = '手机号不能超过 20 个字符';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    const payload: UpdateAdminUserPayload = {
      username: trimmedUsername,
      name: trimmedName,
    };
    if (trimmedPhone !== '') {
      payload.phone = trimmedPhone;
    }
    mutation.mutate(payload);
  };

  const pending = mutation.isPending;

  return (
    <Modal
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      dismissible={!pending}
      size="md"
      title="编辑后台管理员"
      description={`管理员编号 #${item.id} · ${item.username}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button type="submit" form="edit-admin-user-form" loading={pending}>
            保存修改
          </Button>
        </>
      }
    >
      <form
        id="edit-admin-user-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        <FormErrorBanner message={formError} />
        <Input
          label="登录账号"
          required
          value={username}
          onChange={(event) => {
            setUsername(event.target.value);
            clearFieldError('username');
          }}
          maxLength={64}
          autoComplete="off"
          error={fieldErrors.username}
          disabled={pending}
        />
        <Input
          label="管理员姓名"
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            clearFieldError('name');
          }}
          maxLength={50}
          autoComplete="off"
          error={fieldErrors.name}
          disabled={pending}
        />
        <Input
          label="手机号（选填）"
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value);
            clearFieldError('phone');
          }}
          placeholder={item.phone ? `当前：${item.phone}（留空保持不变）` : '请输入手机号'}
          maxLength={20}
          hint="出于隐私保护手机号脱敏显示；留空表示保持原手机号不变。"
          error={fieldErrors.phone}
          disabled={pending}
        />
      </form>
    </Modal>
  );
}

function ResetAdminPasswordModal({
  item,
  onClose,
}: {
  item: AdminUserItem;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (payload: ResetPasswordPayload) =>
      adminApi.rbac.resetAdminUserPassword(item.id, payload),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
      setPassword('');
      const revoked =
        result.tokens_revoked > 0
          ? `已撤销 ${result.tokens_revoked} 个登录会话，`
          : '';
      toast.success(
        '管理员密码已重置',
        `${revoked}初始密码已提交，请通过安全渠道告知 ${item.name}，且不会再次回显密码。`,
      );
      onClose();
    },
    onError: (error) => {
      setFieldErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error, '重置管理员密码失败，请稍后重试'));
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    const nextErrors: Record<string, string> = {};
    if (!password) {
      nextErrors.initial_password = '请输入初始密码';
    } else if (!PASSWORD_PATTERN.test(password)) {
      nextErrors.initial_password = `初始密码格式不正确：${PASSWORD_HINT}`;
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});
    mutation.mutate({ initial_password: password });
  };

  const pending = mutation.isPending;

  return (
    <Modal
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      dismissible={!pending}
      size="md"
      title="重置管理员登录密码"
      description={`${item.name}（${item.username}）`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="reset-admin-password-form"
            variant="danger"
            loading={pending}
          >
            确认重置密码
          </Button>
        </>
      }
    >
      <form
        id="reset-admin-password-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="flex items-start gap-3 rounded-md border border-warning/25 bg-warning-container px-3 py-2.5 text-xs leading-5 text-on-warning-container">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <p>
            重置后该管理员已登录的会话将全部失效，首次使用新密码登录时须再次修改密码。为保障账号安全，提交后页面不会回显密码内容。
          </p>
        </div>
        <FormErrorBanner message={formError} />
        <Input
          label="新的初始密码"
          type="password"
          required
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (fieldErrors.initial_password) {
              setFieldErrors((prev) => ({ ...prev, initial_password: '' }));
            }
          }}
          placeholder="请输入新的初始密码"
          maxLength={20}
          autoComplete="new-password"
          hint={PASSWORD_HINT}
          error={fieldErrors.initial_password}
          disabled={pending}
          leftIcon={KeyRound}
        />
      </form>
    </Modal>
  );
}

function AssignAdminRolesModal({
  item,
  roles,
  rolesLoading,
  rolesError,
  onRetryRoles,
  onClose,
}: {
  item: AdminUserItem;
  roles: RoleItem[];
  rolesLoading: boolean;
  rolesError: string;
  onRetryRoles: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { refreshMe } = useAuth();

  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>(() =>
    item.roles
      .map((role) => role.id)
      .filter((id): id is number => typeof id === 'number'),
  );
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: (roleIds: number[]) =>
      adminApi.rbac.assignAdminUserRoles(item.id, { role_ids: roleIds }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'rbac', 'roles-list'] });
      toast.success('管理员角色已更新', `${item.name}（${item.username}）`);
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 40909) {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'rbac', 'roles-list'] });
        void refreshMe().catch(() => undefined);
      }
      setFieldErrors(getFieldErrors(error));
      setFormError(getErrorMessage(error, '分配管理员角色失败，请稍后重试'));
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (selectedRoleIds.length === 0) {
      setFieldErrors({ role_ids: '请至少选择一个角色' });
      return;
    }
    setFieldErrors({});
    mutation.mutate(selectedRoleIds);
  };

  const pending = mutation.isPending;
  const canSubmit =
    !pending && !rolesLoading && !rolesError && roles.length > 0;

  return (
    <Modal
      open
      onClose={() => {
        if (!pending) onClose();
      }}
      dismissible={!pending}
      size="lg"
      title="分配管理员角色"
      description={`${item.name}（${item.username}）· 完整勾选后提交将覆盖原有角色`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="assign-admin-roles-form"
            loading={pending}
            disabled={!canSubmit}
          >
            保存角色分配
          </Button>
        </>
      }
    >
      <form
        id="assign-admin-roles-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <UserRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            当前角色：
            <span className="font-medium text-foreground">
              {item.roles.length > 0
                ? item.roles.map((role) => role.name).join('、')
                : '未分配'}
            </span>
          </span>
          <span>
            账号状态：{accountStatusMeta(item.status).label}
          </span>
        </div>
        <div className="flex items-start gap-2.5 rounded-md border border-outline-variant bg-surface-low/60 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <p>
            系统会校验至少保留一名启用状态的超级管理员；若调整导致超管保护冲突，将返回具体原因并保留当前弹窗。
          </p>
        </div>
        <FormErrorBanner message={formError} />
        <RolesStateBlock
          roles={roles}
          loading={rolesLoading}
          error={rolesError}
          onRetry={onRetryRoles}
          selectedIds={selectedRoleIds}
          onChange={(nextIds) => {
            setSelectedRoleIds(nextIds);
            if (fieldErrors.role_ids) {
              setFieldErrors((prev) => ({ ...prev, role_ids: '' }));
            }
          }}
          disabled={pending}
          fieldError={fieldErrors.role_ids}
        />
      </form>
    </Modal>
  );
}

/* ==================================================================
 * Tab 2: Admin users
 * ================================================================== */

type AdminModalState =
  | { type: 'create' }
  | { type: 'edit'; item: AdminUserItem }
  | { type: 'reset_password'; item: AdminUserItem }
  | { type: 'assign_roles'; item: AdminUserItem };

function AdminUsersTab() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const {
    hasPermission,
    isSuperAdmin,
    refreshMe,
  } = useAuth();

  const canUpdate = hasPermission('admin_user.update');
  const canStatus = hasPermission('admin_user.status');
  const canResetPassword = hasPermission('admin_user.reset_password');
  const canAssignRole = hasPermission('admin_user.assign_role');
  const canViewRoles = hasPermission('role.view');

  const [keywordInput, setKeywordInput] = useState('');
  const [statusInput, setStatusInput] = useState<'' | AccountStatus>('');
  const [applied, setApplied] = useState<{ keyword: string; status: '' | AccountStatus }>({
    keyword: '',
    status: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalState, setModalState] = useState<AdminModalState | null>(null);
  const [statusTarget, setStatusTarget] = useState<{
    item: AdminUserItem;
    nextStatus: AccountStatus;
  } | null>(null);
  const [statusError, setStatusError] = useState('');

  const params = useMemo<AdminUserListParams>(() => {
    const next: AdminUserListParams = { page, page_size: pageSize };
    if (applied.keyword) next.keyword = applied.keyword;
    if (applied.status) next.status = applied.status;
    return next;
  }, [applied, page, pageSize]);

  const adminQuery = useQuery({
    queryKey: ['admin', 'admin-users', 'list', params],
    queryFn: () => adminApi.rbac.listAdminUsers(params),
    placeholderData: (previous) => previous,
  });

  const rolesNeeded =
    modalState?.type === 'create' || modalState?.type === 'assign_roles';

  const rolesQuery = useQuery({
    queryKey: ['admin', 'rbac', 'roles-list'],
    queryFn: () => adminApi.rbac.listRoles(),
    enabled: rolesNeeded,
    staleTime: 60_000,
  });

  const roles = rolesQuery.data?.items ?? [];
  const rolesLoading = rolesQuery.isPending || rolesQuery.isFetching;
  const rolesError = rolesQuery.isError
    ? getErrorMessage(rolesQuery.error, '角色列表加载失败，请稍后重试。')
    : '';

  const statusMutation = useMutation({
    mutationFn: (vars: { id: number; name: string; status: AccountStatus }) =>
      adminApi.rbac.updateAdminUserStatus(vars.id, { status: vars.status }),
    onSuccess: (result, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      const revoked =
        result.tokens_revoked && result.tokens_revoked > 0
          ? `，已撤销 ${result.tokens_revoked} 个登录会话`
          : '';
      toast.success(
        result.status === 'disabled' ? '管理员已禁用' : '管理员已启用',
        vars.status === 'disabled'
          ? `${vars.name} 已禁用${revoked}`
          : `${vars.name} 已恢复启用`,
      );
      setStatusTarget(null);
      setStatusError('');
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 40909) {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'admin-users'] });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'rbac', 'roles-list'] });
        void refreshMe().catch(() => undefined);
      }
      setStatusError(
        getErrorMessage(
          error,
          '更新管理员状态失败，请稍后重试',
        ),
      );
    },
  });

  const refreshRoles = () => {
    void rolesQuery.refetch();
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setApplied({ keyword: keywordInput.trim(), status: statusInput });
    setPage(1);
  };

  const handleReset = () => {
    setKeywordInput('');
    setStatusInput('');
    setApplied({ keyword: '', status: '' });
    setPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  const openStatusModal = (item: AdminUserItem, nextStatus: AccountStatus) => {
    setStatusError('');
    setStatusTarget({ item, nextStatus });
  };

  const items = adminQuery.data?.items ?? [];
  const pagination = adminQuery.data?.pagination;
  const refreshing = adminQuery.isFetching && !adminQuery.isPending;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant px-4 py-4 sm:px-6">
        <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
          管理后台登录账号、角色分配与登录状态。停用或调整角色时系统将执行超级管理员保护校验。
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canViewRoles ? (
            <Link to="/rbac/roles" className={ROLE_LINK_CLASS}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              角色与权限配置
            </Link>
          ) : null}
          {isSuperAdmin ? (
            <Button
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => setModalState({ type: 'create' })}
            >
              新增管理员
            </Button>
          ) : null}
        </div>
      </div>

      <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.5fr)_minmax(160px,1fr)_auto]"
          onSubmit={handleSearch}
          noValidate
        >
          <Input
            label="关键词"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            placeholder="登录账号 / 管理员姓名"
            leftIcon={Search}
            maxLength={64}
            containerClassName="justify-end"
          />
          <Select
            label="账号状态"
            value={statusInput}
            onChange={(event) =>
              setStatusInput(event.target.value as '' | AccountStatus)
            }
            containerClassName="justify-end"
          >
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已禁用</option>
          </Select>
          <div className="flex items-end gap-2">
            <Button type="submit" leftIcon={<Search className="h-4 w-4" />}>
              查询
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={handleReset}
            >
              重置
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              loading={refreshing}
              onClick={() => void adminQuery.refetch()}
              aria-label="刷新后台管理员列表"
            />
          </div>
        </form>
      </div>

      {adminQuery.isPending ? (
        <div className="p-4 sm:p-6">
          <LoadingState
            compact
            title="正在加载后台管理员…"
            description="正在获取管理员账号、角色与登录状态。"
          />
        </div>
      ) : adminQuery.isError ? (
        adminQuery.error instanceof ApiError && adminQuery.error.isForbidden ? (
          <div className="p-4 sm:p-6">
            <ForbiddenState description="当前账号无权查看后台管理员，请联系超级管理员开通 admin_user.view 权限。" />
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            <ErrorState
              description={getErrorMessage(
                adminQuery.error,
                '后台管理员列表加载失败，请稍后重试。',
              )}
              onRetry={() => void adminQuery.refetch()}
            />
          </div>
        )
      ) : items.length === 0 ? (
        <div className="p-4 sm:p-6">
          <EmptyState
            title="暂无符合条件的后台管理员"
            description="可以调整账号状态、更换关键词后重新查询。"
            action={
              <Button variant="outline" size="sm" onClick={handleReset}>
                清空筛选条件
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                    管理员
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    手机号
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    角色
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    状态
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    最后登录
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70">
                {items.map((item) => {
                  const meta = accountStatusMeta(item.status);
                  return (
                    <tr
                      key={item.id}
                      className="align-top transition-state hover:bg-surface-low/60"
                    >
                      <td className="px-4 py-3.5 sm:px-6">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">
                            {item.name || '—'}
                          </span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.username}
                          </span>
                        </div>
                      </td>
                      <td className="numeric-tabular px-4 py-3.5 font-mono text-xs text-muted-foreground">
                        {maskPhone(item.phone)}
                      </td>
                      <td className="px-4 py-3.5">
                        {item.roles.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {item.roles.map((role, index) => (
                              <Badge
                                key={role.id ?? `${role.name}-${index}`}
                                variant={
                                  role.code === 'super_admin' ? 'secondary' : 'neutral'
                                }
                                size="sm"
                              >
                                {role.name}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">未分配</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={meta.variant} size="sm" dot>
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="numeric-tabular px-4 py-3.5 text-xs text-muted-foreground">
                        {formatDateTime(item.last_login_at)}
                      </td>
                      <td className="px-4 py-3.5 sm:px-6">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {canUpdate ? (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<Pencil className="h-3.5 w-3.5" />}
                              onClick={() => setModalState({ type: 'edit', item })}
                            >
                              编辑
                            </Button>
                          ) : null}
                          {canAssignRole ? (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                              onClick={() =>
                                setModalState({ type: 'assign_roles', item })
                              }
                            >
                              分配角色
                            </Button>
                          ) : null}
                          {canResetPassword ? (
                            <Button
                              variant="outline"
                              size="sm"
                              leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                              onClick={() =>
                                setModalState({ type: 'reset_password', item })
                              }
                            >
                              重置密码
                            </Button>
                          ) : null}
                          {canStatus ? (
                            item.status === 'active' ? (
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Ban className="h-3.5 w-3.5" />}
                                onClick={() => openStatusModal(item, 'disabled')}
                              >
                                禁用
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                onClick={() => openStatusModal(item, 'active')}
                              >
                                启用
                              </Button>
                            )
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
              page={pagination.page}
              pageSize={pagination.page_size}
              total={pagination.total}
              totalPages={pagination.total_pages}
              onChange={setPage}
              onPageSizeChange={handlePageSizeChange}
            />
          ) : null}
        </>
      )}

      {modalState?.type === 'create' && isSuperAdmin ? (
        <CreateAdminUserModal
          roles={roles}
          rolesLoading={rolesLoading}
          rolesError={rolesError}
          onRetryRoles={refreshRoles}
          onClose={() => setModalState(null)}
        />
      ) : null}

      {modalState?.type === 'edit' ? (
        <EditAdminUserModal
          item={modalState.item}
          onClose={() => setModalState(null)}
        />
      ) : null}

      {modalState?.type === 'reset_password' ? (
        <ResetAdminPasswordModal
          item={modalState.item}
          onClose={() => setModalState(null)}
        />
      ) : null}

      {modalState?.type === 'assign_roles' ? (
        <AssignAdminRolesModal
          item={modalState.item}
          roles={roles}
          rolesLoading={rolesLoading}
          rolesError={rolesError}
          onRetryRoles={refreshRoles}
          onClose={() => setModalState(null)}
        />
      ) : null}

      {statusTarget ? (
        <StatusConfirmModal
          target={{
            name: statusTarget.item.name || statusTarget.item.username,
            account: statusTarget.item.username,
            nextStatus: statusTarget.nextStatus,
          }}
          scopeLabel="后台管理员"
          note="系统将校验必须至少保留一名启用状态的超级管理员；若触发保护，将显示服务端具体原因并刷新管理员列表。"
          pending={statusMutation.isPending}
          error={statusError}
          onClose={() => {
            if (!statusMutation.isPending) {
              setStatusTarget(null);
              setStatusError('');
            }
          }}
          onConfirm={() => {
            if (!statusTarget) return;
            setStatusError('');
            statusMutation.mutate({
              id: statusTarget.item.id,
              name: statusTarget.item.name || statusTarget.item.username,
              status: statusTarget.nextStatus,
            });
          }}
        />
      ) : null}
    </>
  );
}

/* ==================================================================
 * Tab 3: Operation logs
 * ================================================================== */

function OperationLogDetailModal({
  logId,
  onClose,
}: {
  logId: number;
  onClose: () => void;
}) {
  const detailQuery = useQuery({
    queryKey: ['admin', 'operation-logs', 'detail', logId],
    queryFn: () => adminApi.operationLogs.get(logId),
  });

  const log: OperationLogItem | undefined = detailQuery.data;

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="操作日志详情"
      description={`日志编号 #${logId} · A-LOG-02`}
      footer={
        <Button variant="outline" onClick={onClose}>
          关闭
        </Button>
      }
    >
      {detailQuery.isPending ? (
        <LoadingState
          compact
          title="正在加载日志详情…"
          description="正在获取操作日志完整快照。"
        />
      ) : detailQuery.isError ? (
        <ErrorState
          compact
          title="操作日志详情加载失败"
          description={getErrorMessage(
            detailQuery.error,
            '无法加载操作日志详情，请稍后重试。',
          )}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : log ? (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            <DetailItem label="日志 ID" value={`#${log.id}`} mono />
            <DetailItem label="发生时间" value={formatDateTime(log.created_at)} />
            <DetailItem
              label="事件类型"
              value={
                <Badge variant={eventTypeBadgeVariant(log.event_type)} size="sm">
                  {eventTypeLabel(log.event_type)}
                </Badge>
              }
            />
            <DetailItem label="模块" value={log.module || '—'} mono />
            <DetailItem label="动作" value={log.action || '—'} mono />
            <DetailItem label="操作账号" value={log.actor_account || '—'} mono />
            <DetailItem label="操作人" value={log.actor_name || '—'} />
            <DetailItem label="角色快照" value={log.actor_roles || '—'} />
            <DetailItem label="目标类型" value={log.target_type || '—'} mono />
            <DetailItem
              label="目标 ID"
              value={log.target_id !== null && log.target_id !== undefined ? `#${log.target_id}` : '—'}
              mono
            />
            <DetailItem label="IP 地址" value={log.ip_address || '—'} mono />
            <DetailItem
              label="User-Agent"
              value={log.user_agent || '—'}
              className="sm:col-span-2"
            />
            <DetailItem
              label="操作摘要"
              value={log.summary || '—'}
              className="sm:col-span-2"
            />
          </dl>
          <div className="flex min-w-0 flex-col gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              变更详情
            </h3>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-md border border-outline-variant bg-surface-low p-3 font-mono text-xs leading-5 text-foreground">
              {formatDetailValue(log.detail)}
            </pre>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function OperationLogsTab() {
  const [eventTypeInput, setEventTypeInput] = useState('');
  const [moduleInput, setModuleInput] = useState('');
  const [actorAccountInput, setActorAccountInput] = useState('');
  const [applied, setApplied] = useState({
    eventType: '',
    module: '',
    actorAccount: '',
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [detailId, setDetailId] = useState<number | null>(null);

  const params = useMemo<OperationLogQueryParams>(() => {
    const next: OperationLogQueryParams = { page, page_size: pageSize };
    if (applied.eventType) next.event_type = applied.eventType;
    if (applied.module) next.module = applied.module;
    if (applied.actorAccount) next.actor_account = applied.actorAccount;
    return next;
  }, [applied, page, pageSize]);

  const logsQuery = useQuery({
    queryKey: ['admin', 'operation-logs', 'list', params],
    queryFn: () => adminApi.operationLogs.list(params),
    placeholderData: (previous) => previous,
  });

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setApplied({
      eventType: eventTypeInput,
      module: moduleInput,
      actorAccount: actorAccountInput.trim(),
    });
    setPage(1);
  };

  const handleReset = () => {
    setEventTypeInput('');
    setModuleInput('');
    setActorAccountInput('');
    setApplied({ eventType: '', module: '', actorAccount: '' });
    setPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  const items = logsQuery.data?.items ?? [];
  const pagination = logsQuery.data?.pagination;
  const refreshing = logsQuery.isFetching && !logsQuery.isPending;

  return (
    <>
      <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1fr)_minmax(200px,1fr)_minmax(190px,1fr)_auto]"
          onSubmit={handleSearch}
          noValidate
        >
          <Select
            label="事件类型"
            value={eventTypeInput}
            onChange={(event) => setEventTypeInput(event.target.value)}
            containerClassName="justify-end"
          >
            <option value="">全部事件类型</option>
            {EVENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select
            label="业务模块"
            value={moduleInput}
            onChange={(event) => setModuleInput(event.target.value)}
            containerClassName="justify-end"
          >
            <option value="">全部模块</option>
            {MODULE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Input
            label="操作账号"
            value={actorAccountInput}
            onChange={(event) => setActorAccountInput(event.target.value)}
            placeholder="登录账号 / 管理员账号"
            maxLength={64}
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
              onClick={handleReset}
            >
              重置
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              loading={refreshing}
              onClick={() => void logsQuery.refetch()}
              aria-label="刷新系统操作日志"
            />
          </div>
        </form>
      </div>

      {logsQuery.isPending ? (
        <div className="p-4 sm:p-6">
          <LoadingState
            compact
            title="正在加载系统操作日志…"
            description="正在按时间倒序获取后台操作审计记录。"
          />
        </div>
      ) : logsQuery.isError ? (
        logsQuery.error instanceof ApiError && logsQuery.error.isForbidden ? (
          <div className="p-4 sm:p-6">
            <ForbiddenState description="当前账号无权查看系统操作日志，请联系超级管理员开通 operation_log.view 权限。" />
          </div>
        ) : (
          <div className="p-4 sm:p-6">
            <ErrorState
              description={getErrorMessage(
                logsQuery.error,
                '系统操作日志加载失败，请稍后重试。',
              )}
              onRetry={() => void logsQuery.refetch()}
            />
          </div>
        )
      ) : items.length === 0 ? (
        <div className="p-4 sm:p-6">
          <EmptyState
            title="暂无符合条件的系统操作日志"
            description="可以调整事件类型、业务模块、操作账号后重新查询。"
            action={
              <Button variant="outline" size="sm" onClick={handleReset}>
                清空筛选条件
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                    发生时间
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    事件类型
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    操作账号
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    模块 / 动作
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    操作摘要
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    IP 地址
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70">
                {items.map((log) => (
                  <tr
                    key={log.id}
                    className="align-top transition-state hover:bg-surface-low/60"
                  >
                    <td className="numeric-tabular whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground sm:px-6">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        {formatDateTime(log.created_at)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={eventTypeBadgeVariant(log.event_type)}
                        size="sm"
                        dot
                      >
                        {eventTypeLabel(log.event_type)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {log.actor_account || '—'}
                        </span>
                        {log.actor_name ? (
                          <span className="text-[11px] text-muted-foreground">
                            {log.actor_name}
                            {log.actor_roles ? ` · ${log.actor_roles}` : ''}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono text-xs text-foreground">
                          {log.module || '—'}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {log.action || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="max-w-[320px] px-4 py-3.5">
                      <p className="line-clamp-2 text-xs leading-5 text-foreground">
                        {log.summary || '—'}
                      </p>
                      {log.target_type ? (
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {log.target_type}
                          {log.target_id !== null && log.target_id !== undefined
                            ? ` #${log.target_id}`
                            : ''}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">
                      {log.ip_address || '—'}
                    </td>
                    <td className="px-4 py-3.5 sm:px-6">
                      <div className="flex justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => setDetailId(log.id)}
                        >
                          详情
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination ? (
            <Pagination
              page={pagination.page}
              pageSize={pagination.page_size}
              total={pagination.total}
              totalPages={pagination.total_pages}
              onChange={setPage}
              onPageSizeChange={handlePageSizeChange}
            />
          ) : null}
        </>
      )}

      {detailId !== null ? (
        <OperationLogDetailModal
          logId={detailId}
          onClose={() => setDetailId(null)}
        />
      ) : null}
    </>
  );
}

/* ==================================================================
 * Users aggregate page (web_6)
 * ================================================================== */

function UsersPageContent() {
  const { hasPermission } = useAuth();
  const canUser = hasPermission('user.view');
  const canAdmin = hasPermission('admin_user.view');
  const canLog = hasPermission('operation_log.view');
  const canRoleView = hasPermission('role.view');
  const canUserStatus = hasPermission('user.status');

  const tabs = useMemo<
    Array<{ key: UsersTab; label: string; icon: typeof Users }>
  >(() => {
    const list: Array<{ key: UsersTab; label: string; icon: typeof Users }> = [];
    if (canUser) {
      list.push({ key: 'mini_users', label: '小程序注册用户', icon: Users });
    }
    if (canAdmin) {
      list.push({ key: 'admin_users', label: '后台管理员', icon: ShieldCheck });
    }
    if (canLog) {
      list.push({ key: 'operation_logs', label: '系统操作日志', icon: History });
    }
    return list;
  }, [canUser, canAdmin, canLog]);

  const [selectedTab, setSelectedTab] = useState<UsersTab | null>(null);
  const resolvedTab =
    selectedTab && tabs.some((tab) => tab.key === selectedTab)
      ? selectedTab
      : tabs[0]?.key;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Users &amp; Access · 用户与权限
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            用户、角色权限与操作日志
          </h2>
          <p className="max-w-2xl text-sm leading-[22px] text-muted-foreground">
            查询小程序注册用户并管理账号状态，维护后台管理员与角色分配，按条件检索系统操作审计日志。
          </p>
        </div>
      </section>

      {tabs.length === 0 ? (
        canRoleView ? (
          <Card>
            <div className="flex flex-col gap-4 p-6">
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold text-foreground">
                  角色与权限矩阵配置
                </h3>
                <p className="text-xs leading-[18px] text-muted-foreground">
                  当前账号拥有 role.view 权限，可直接进入角色与权限矩阵页面查看固定角色与权限配置。
                </p>
              </div>
              <div>
                <Link to="/rbac/roles" className={ROLE_LINK_CLASS}>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  进入角色与权限配置
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <ForbiddenState description="当前账号无权访问用户、管理员或操作日志模块，请联系超级管理员开通相应权限。" />
        )
      ) : (
        <Card>
          <div
            className="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 pt-4 sm:px-6"
            role="tablist"
            aria-label="用户与权限分类"
          >
            {tabs.map((tab) => {
              const isActive = resolvedTab === tab.key;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedTab(tab.key)}
                  className={cn(
                    'relative -mb-px inline-flex h-10 items-center gap-2 rounded-t-md border-b-2 px-3 text-sm font-medium transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isActive
                      ? 'border-primary text-primary'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {tab.label}
                  {isActive ? (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {resolvedTab === 'mini_users' && canUser ? (
            <MiniUsersTab canStatus={canUserStatus} />
          ) : null}
          {resolvedTab === 'admin_users' && canAdmin ? <AdminUsersTab /> : null}
          {resolvedTab === 'operation_logs' && canLog ? <OperationLogsTab /> : null}
        </Card>
      )}

      {tabs.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] leading-4 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            管理员停用或角色调整由后端执行超级管理员保护（40909），失败时将展示具体原因。
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            手机号统一脱敏展示，密码类信息提交后不再回显。
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function UsersPage() {
  const { hasAnyPermission } = useAuth();

  if (
    !hasAnyPermission([
      'user.view',
      'admin_user.view',
      'role.view',
      'operation_log.view',
    ])
  ) {
    return (
      <ForbiddenState description="当前账号无权访问用户、管理员、角色或操作日志模块，请联系超级管理员开通相应权限。" />
    );
  }

  return <UsersPageContent />;
}

export default UsersPage;
