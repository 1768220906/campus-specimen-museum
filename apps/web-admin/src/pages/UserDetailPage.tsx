import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Package,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  adminApi,
  type AccountStatus,
  type UserRecordType,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { cn, formatDate, formatDateTime, formatNumber } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';

/* ==================================================================
 * Constants & helpers
 * ================================================================== */

const IDENTITY_LABELS: Record<string, string> = {
  student: '学生',
  teacher: '教师',
  other_campus: '其他校园人员',
};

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

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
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

interface StatusMeta {
  label: string;
  variant: BadgeVariant;
}

const RESERVATION_STATUS_MAP: Record<string, StatusMeta> = {
  pending_review: { label: '待审核', variant: 'warning' },
  approved: { label: '已通过', variant: 'success' },
  rejected: { label: '已拒绝', variant: 'danger' },
  cancelled: { label: '已取消', variant: 'neutral' },
  completed: { label: '已完成', variant: 'success' },
};

const BORROWING_STATUS_MAP: Record<string, StatusMeta> = {
  pending_review: { label: '待审核', variant: 'warning' },
  pending_lend: { label: '待借出', variant: 'primary' },
  borrowed: { label: '借用中', variant: 'primary' },
  partially_returned: { label: '部分归还', variant: 'warning' },
  returned: { label: '已归还', variant: 'success' },
  rejected: { label: '已拒绝', variant: 'danger' },
  cancelled: { label: '已取消', variant: 'neutral' },
};

const ACTIVITY_REGISTRATION_STATUS_MAP: Record<string, StatusMeta> = {
  pending_review: { label: '待审核', variant: 'warning' },
  approved: { label: '已通过', variant: 'success' },
  rejected: { label: '已拒绝', variant: 'danger' },
  cancelled: { label: '已取消', variant: 'neutral' },
  attended: { label: '已参加', variant: 'success' },
  no_show: { label: '未到场', variant: 'danger' },
};

function resolveStatusMeta(
  status: unknown,
  map: Record<string, StatusMeta>,
): StatusMeta {
  if (typeof status === 'string' && status) {
    return map[status] ?? { label: status, variant: 'neutral' };
  }
  return { label: '—', variant: 'neutral' };
}

function displayValue(value: unknown, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return fallback;
}

function displayNumber(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'string') {
    return formatNumber(value);
  }
  return '—';
}

function displayDate(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return formatDate(value);
  }
  return '—';
}

function displayDateTime(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return formatDateTime(value);
  }
  return '—';
}

type RecordTab = 'reservations' | 'borrowings' | 'activities';

const RECORD_TABS: Array<{
  key: RecordTab;
  label: string;
  type: UserRecordType;
  description: string;
}> = [
  {
    key: 'reservations',
    label: '参观预约',
    type: 'reservation',
    description: '该用户提交的参观预约申请与到馆状态。',
  },
  {
    key: 'borrowings',
    label: '标本借用',
    type: 'borrowing',
    description: '该用户提交的标本借用申请与流转状态。',
  },
  {
    key: 'activities',
    label: '活动报名',
    type: 'activity_registration',
    description: '该用户报名的科普活动与参与状态。',
  },
];

const BACK_LINK_CLASS =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md border border-outline-variant bg-card px-4 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
const ROW_LINK_CLASS =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-card px-3 text-xs font-medium text-foreground shadow-card transition-state hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function InfoItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          'break-words text-sm leading-5 text-foreground',
          mono && 'numeric-tabular font-mono text-xs',
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function StatusBadge({
  status,
  map,
}: {
  status: unknown;
  map: Record<string, StatusMeta>;
}) {
  const meta = resolveStatusMeta(status, map);
  return (
    <Badge variant={meta.variant} size="sm" dot>
      {meta.label}
    </Badge>
  );
}

/* ==================================================================
 * Detail content (A-USR-02 + A-USR-04 + A-USR-03)
 * ================================================================== */

function UserDetailContent({ userId }: { userId: number }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canStatus = hasPermission('user.status');

  const [activeTab, setActiveTab] = useState<RecordTab>('reservations');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [statusError, setStatusError] = useState('');

  const detailQuery = useQuery({
    queryKey: ['admin', 'mini-users', 'detail', userId],
    queryFn: () => adminApi.users.get(userId),
  });

  const activeTabMeta = useMemo(
    () => RECORD_TABS.find((tab) => tab.key === activeTab) ?? RECORD_TABS[0],
    [activeTab],
  );

  const recordsQuery = useQuery({
    queryKey: [
      'admin',
      'mini-users',
      'records',
      userId,
      activeTabMeta.type,
      page,
      pageSize,
    ],
    queryFn: () =>
      adminApi.users.records(userId, {
        type: activeTabMeta.type,
        page,
        page_size: pageSize,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: (status: AccountStatus) =>
      adminApi.users.updateStatus(userId, { status }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'mini-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      const revoked = result.tokens_revoked
        ? `，已撤销 ${result.tokens_revoked} 个登录会话`
        : '';
      toast.success(
        result.status === 'disabled' ? '用户账号已禁用' : '用户账号已启用',
        result.status === 'disabled'
          ? `该用户将无法登录小程序${revoked}`
          : '该用户可重新登录小程序并继续使用各项服务',
      );
      setConfirmOpen(false);
      setStatusError('');
    },
    onError: (error) => {
      setStatusError(getErrorMessage(error, '更新用户状态失败，请稍后重试'));
    },
  });

  const handleTabChange = (tab: RecordTab) => {
    setActiveTab(tab);
    setPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  if (detailQuery.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Link to="/users" className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-primary">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          返回用户列表
        </Link>
        <LoadingState
          title="正在加载用户详情档案…"
          description="正在获取校园用户基本资料、业务统计与记录。"
        />
      </div>
    );
  }

  if (detailQuery.isError) {
    if (detailQuery.error instanceof ApiError && detailQuery.error.isForbidden) {
      return (
        <ForbiddenState description="当前账号无权查看该校园用户详情，请联系超级管理员开通 user.view 权限。" />
      );
    }
    const notFound =
      detailQuery.error instanceof ApiError && detailQuery.error.isNotFound;
    return (
      <div className="flex flex-col gap-4">
        <Link to="/users" className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-primary">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          返回用户列表
        </Link>
        <ErrorState
          title={notFound ? '用户不存在' : undefined}
          description={
            notFound
              ? '该小程序用户可能已被删除，或用户编号无效。'
              : getErrorMessage(
                  detailQuery.error,
                  '用户详情档案加载失败，请稍后重试。',
                )
          }
          onRetry={notFound ? undefined : () => void detailQuery.refetch()}
          action={
            notFound ? (
              <Link to="/users" className={ROW_LINK_CLASS}>
                返回用户列表
              </Link>
            ) : undefined
          }
        />
      </div>
    );
  }

  const detail = detailQuery.data;
  const statusActive = detail.status === 'active';
  const nextStatus: AccountStatus = statusActive ? 'disabled' : 'active';

  const stats = detail.stats;
  const statItems = [
    {
      label: '参观预约',
      value: stats?.reservation_count,
      hint: '累计提交参观预约',
      icon: CalendarClock,
      tone: 'bg-primary/10 text-primary',
    },
    {
      label: '未到馆 / 爽约',
      value: stats?.no_show_count,
      hint: '到馆核验为未到馆',
      icon: Clock,
      tone: 'bg-warning-container text-warning',
    },
    {
      label: '标本借用',
      value: stats?.borrowing_count,
      hint: '累计提交借用申请',
      icon: Package,
      tone: 'bg-secondary/15 text-secondary',
    },
    {
      label: '活动报名',
      value: stats?.registration_count,
      hint: '累计报名科普活动',
      icon: ClipboardList,
      tone: 'bg-success-container text-success',
    },
  ];

  const recordItems = recordsQuery.data?.items ?? [];
  const pagination = recordsQuery.data?.pagination;
  const refreshing =
    (detailQuery.isFetching && !detailQuery.isPending) ||
    (recordsQuery.isFetching && !recordsQuery.isPending);

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <section className="flex flex-col gap-4">
        <Link
          to="/users"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          返回用户列表
        </Link>
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
              User Profile · 校园用户详情档案
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
                {detail.real_name || '未填写姓名'}
              </h2>
              <Badge variant={statusActive ? 'success' : 'danger'} size="sm" dot>
                {statusActive ? '正常' : '已禁用'}
              </Badge>
              <Badge variant="primary" size="sm">
                {getIdentityLabel(detail)}
              </Badge>
            </div>
            <p className="text-sm leading-[22px] text-muted-foreground">
              用户编号 #{detail.id}
              {detail.nickname ? ` · 昵称 ${detail.nickname}` : ''}
              {' · '}注册于 {formatDateTime(detail.registered_at)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              loading={refreshing}
              onClick={() => {
                void detailQuery.refetch();
                void recordsQuery.refetch();
              }}
            >
              刷新档案
            </Button>
            {canStatus ? (
              statusActive ? (
                <Button
                  variant="outline"
                  leftIcon={<Ban className="h-4 w-4" />}
                  onClick={() => {
                    setStatusError('');
                    setConfirmOpen(true);
                  }}
                >
                  禁用账号
                </Button>
              ) : (
                <Button
                  variant="primary"
                  leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  onClick={() => {
                    setStatusError('');
                    setConfirmOpen(true);
                  }}
                >
                  启用账号
                </Button>
              )
            ) : null}
          </div>
        </div>
      </section>

      {/* Basic profile */}
      <Card>
        <CardHeader>
          <CardTitle>基本资料</CardTitle>
          <CardDescription>
            小程序注册档案与身份信息，手机号由服务端脱敏返回。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
            <InfoItem label="用户 ID" value={`#${detail.id}`} mono />
            <InfoItem label="真实姓名" value={detail.real_name || '—'} />
            <InfoItem label="昵称" value={detail.nickname || '—'} />
            <InfoItem
              label="身份类型"
              value={
                <Badge variant="primary" size="sm">
                  {getIdentityLabel(detail)}
                </Badge>
              }
            />
            <InfoItem label="手机号" value={maskPhone(detail.phone)} mono />
            <InfoItem
              label="学号 / 工号"
              value={detail.student_staff_no || '—'}
              mono
            />
            <InfoItem label="所属学院" value={detail.college || '—'} />
            <InfoItem
              label="账号状态"
              value={
                <Badge
                  variant={statusActive ? 'success' : 'danger'}
                  size="sm"
                  dot
                >
                  {statusActive ? '正常' : '已禁用'}
                </Badge>
              }
            />
            <InfoItem
              label="注册时间"
              value={formatDateTime(detail.registered_at)}
            />
          </dl>
        </CardContent>
      </Card>

      {/* Statistics */}
      <section
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="用户业务统计"
      >
        {statItems.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-muted-foreground">
                    {item.label}
                  </span>
                  <span className="numeric-tabular font-display text-2xl font-semibold leading-8 text-foreground">
                    {formatNumber(item.value ?? 0)}
                  </span>
                  <span className="text-[11px] leading-4 text-muted-foreground">
                    {item.hint}
                  </span>
                </div>
                <span
                  className={cn(
                    'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                    item.tone,
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </section>

      {/* Records */}
      <Card>
        <CardHeader className="pb-0">
          <CardTitle>业务记录</CardTitle>
          <CardDescription>{activeTabMeta.description}</CardDescription>
        </CardHeader>

        <div
          className="mt-4 flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 sm:px-6"
          role="tablist"
          aria-label="用户业务记录类型"
        >
          {RECORD_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.key)}
                className={cn(
                  'relative -mb-px inline-flex h-10 items-center gap-2 rounded-t-md border-b-2 px-3 text-sm font-medium transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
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

        {recordsQuery.isPending ? (
          <div className="p-4 sm:p-6">
            <LoadingState
              compact
              title={`正在加载${activeTabMeta.label}记录…`}
              description="正在获取该用户在当前业务类型下的记录。"
            />
          </div>
        ) : recordsQuery.isError ? (
          recordsQuery.error instanceof ApiError && recordsQuery.error.isForbidden ? (
            <div className="p-4 sm:p-6">
              <ForbiddenState description="当前账号无权查看该用户的业务记录，请联系超级管理员开通 user.view 权限。" />
            </div>
          ) : (
            <div className="p-4 sm:p-6">
              <ErrorState
                description={getErrorMessage(
                  recordsQuery.error,
                  `${activeTabMeta.label}记录加载失败，请稍后重试。`,
                )}
                onRetry={() => void recordsQuery.refetch()}
              />
            </div>
          )
        ) : recordItems.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              title={`暂无${activeTabMeta.label}记录`}
              description={`该用户目前没有${activeTabMeta.label}相关记录，可切换其他业务标签查看。`}
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              {activeTab === 'reservations' ? (
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                      <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                        预约编号
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        参观日期
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        参观时段
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        预约人数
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
                    {recordItems.map((record, index) => {
                      const recordId = Number(record.id);
                      const hasId = Number.isFinite(recordId) && recordId > 0;
                      return (
                        <tr
                          key={hasId ? recordId : index}
                          className="align-top transition-state hover:bg-surface-low/60"
                        >
                          <td className="px-4 py-3.5 sm:px-6">
                            {hasId ? (
                              <Link
                                to={`/reservations/${recordId}`}
                                className="font-mono text-xs font-semibold text-primary underline-offset-4 hover:underline"
                              >
                                {displayValue(record.reservation_no)}
                              </Link>
                            ) : (
                              <span className="font-mono text-xs text-foreground">
                                {displayValue(record.reservation_no)}
                              </span>
                            )}
                          </td>
                          <td className="numeric-tabular px-4 py-3.5 text-xs text-foreground">
                            {displayDate(record.visit_date)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-muted-foreground">
                            {displayValue(record.slot_name)}
                          </td>
                          <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px] font-medium text-foreground">
                            {displayNumber(record.party_size)}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              status={record.status}
                              map={RESERVATION_STATUS_MAP}
                            />
                          </td>
                          <td className="px-4 py-3.5 sm:px-6">
                            <div className="flex justify-end">
                              {hasId ? (
                                <Link
                                  to={`/reservations/${recordId}`}
                                  className={ROW_LINK_CLASS}
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  详情
                                </Link>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : activeTab === 'borrowings' ? (
                <table className="w-full min-w-[940px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                      <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                        借用编号
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        标本名称
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-medium">
                        申请数量
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        计划借用日期
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        预计归还日期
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
                    {recordItems.map((record, index) => {
                      const recordId = Number(record.id);
                      const hasId = Number.isFinite(recordId) && recordId > 0;
                      return (
                        <tr
                          key={hasId ? recordId : index}
                          className="align-top transition-state hover:bg-surface-low/60"
                        >
                          <td className="px-4 py-3.5 sm:px-6">
                            {hasId ? (
                              <Link
                                to={`/borrowings/${recordId}`}
                                className="font-mono text-xs font-semibold text-primary underline-offset-4 hover:underline"
                              >
                                {displayValue(record.borrowing_no)}
                              </Link>
                            ) : (
                              <span className="font-mono text-xs text-foreground">
                                {displayValue(record.borrowing_no)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-medium text-foreground">
                            {displayValue(record.specimen_name)}
                          </td>
                          <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px] font-medium text-foreground">
                            {displayNumber(record.request_quantity)}
                          </td>
                          <td className="numeric-tabular px-4 py-3.5 text-xs text-muted-foreground">
                            {displayDate(record.planned_borrow_date)}
                          </td>
                          <td className="numeric-tabular px-4 py-3.5 text-xs text-muted-foreground">
                            {displayDate(record.expected_return_date)}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              status={record.status}
                              map={BORROWING_STATUS_MAP}
                            />
                          </td>
                          <td className="px-4 py-3.5 sm:px-6">
                            <div className="flex justify-end">
                              {hasId ? (
                                <Link
                                  to={`/borrowings/${recordId}`}
                                  className={ROW_LINK_CLASS}
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  详情
                                </Link>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                      <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                        活动名称
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        报名时间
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
                    {recordItems.map((record, index) => {
                      const activityId = Number(record.activity_id);
                      const hasActivityId =
                        Number.isFinite(activityId) && activityId > 0;
                      return (
                        <tr
                          key={displayValue(record.id, String(index))}
                          className="align-top transition-state hover:bg-surface-low/60"
                        >
                          <td className="px-4 py-3.5 text-xs font-medium text-foreground sm:px-6">
                            {displayValue(record.activity_title)}
                          </td>
                          <td className="numeric-tabular px-4 py-3.5 text-xs text-muted-foreground">
                            {displayDateTime(record.registered_at)}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              status={record.status}
                              map={ACTIVITY_REGISTRATION_STATUS_MAP}
                            />
                          </td>
                          <td className="px-4 py-3.5 sm:px-6">
                            <div className="flex justify-end">
                              {hasActivityId ? (
                                <Link
                                  to={`/content/activities/${activityId}/registrations`}
                                  className={ROW_LINK_CLASS}
                                >
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                  查看报名
                                </Link>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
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
      </Card>

      {/* Enable / disable confirmation */}
      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!statusMutation.isPending) {
            setConfirmOpen(false);
            setStatusError('');
          }
        }}
        dismissible={!statusMutation.isPending}
        size="sm"
        title={statusActive ? '确认禁用用户账号' : '确认启用用户账号'}
        description={`${detail.real_name || '未填写姓名'}（#${detail.id}${detail.nickname ? ` · ${detail.nickname}` : ''}）`}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                if (!statusMutation.isPending) {
                  setConfirmOpen(false);
                  setStatusError('');
                }
              }}
              disabled={statusMutation.isPending}
            >
              取消
            </Button>
            <Button
              variant={statusActive ? 'danger' : 'primary'}
              loading={statusMutation.isPending}
              onClick={() => {
                setStatusError('');
                statusMutation.mutate(nextStatus);
              }}
            >
              {statusActive ? '确认禁用' : '确认启用'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3 rounded-md border border-outline-variant bg-surface-low px-3 py-3">
            <span
              className={cn(
                'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                statusActive
                  ? 'bg-destructive-container text-destructive'
                  : 'bg-success-container text-success',
              )}
              aria-hidden="true"
            >
              {statusActive ? (
                <Ban className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </span>
            <p className="text-xs leading-5 text-muted-foreground">
              {statusActive
                ? '禁用后该用户将无法登录小程序，已登录会话会被立即撤销；历史预约、借用、报名记录仍会保留。'
                : '启用后该用户可重新登录小程序并继续使用预约、借用与活动报名功能。'}
            </p>
          </div>
          {statusError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
            >
              {statusError}
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

/* ==================================================================
 * User detail page (web_22)
 * ================================================================== */

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useAuth();

  if (!hasPermission('user.view')) {
    return (
      <ForbiddenState description="当前账号无权查看校园用户详情档案，请联系超级管理员开通 user.view 权限。" />
    );
  }

  const numericId = Number(id);
  if (!id || !Number.isInteger(numericId) || numericId <= 0) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/users"
          className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          返回用户列表
        </Link>
        <ErrorState
          title="无效的用户编号"
          description="地址中的用户编号格式不正确，请从用户列表重新进入。"
          action={
            <Link to="/users" className={BACK_LINK_CLASS}>
              返回用户列表
            </Link>
          }
        />
      </div>
    );
  }

  return <UserDetailContent userId={numericId} />;
}

export default UserDetailPage;
