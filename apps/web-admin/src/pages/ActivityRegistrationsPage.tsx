import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type ActivityRegistrationItem,
  type ActivityRegistrationStatus,
  type ActivityRegistrationsParams,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import { formatDateTime, formatNumber } from '../lib/utils';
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

const REGISTRATION_STATUS_META: Record<
  ActivityRegistrationStatus,
  { label: string; variant: BadgeVariant }
> = {
  pending_review: { label: '待审核', variant: 'warning' },
  approved: { label: '已通过', variant: 'success' },
  rejected: { label: '已拒绝', variant: 'danger' },
  cancelled: { label: '已取消', variant: 'neutral' },
  attended: { label: '已参加', variant: 'primary' },
  no_show: { label: '已爽约', variant: 'danger' },
};

type RegistrationTab = 'all' | ActivityRegistrationStatus;

const REGISTRATION_TABS: Array<{ value: RegistrationTab; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'pending_review', label: '待审核' },
  { value: 'approved', label: '已通过' },
  { value: 'rejected', label: '已拒绝' },
  { value: 'cancelled', label: '已取消' },
  { value: 'attended', label: '已参加' },
  { value: 'no_show', label: '已爽约' },
];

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

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const fieldErrors = mapApiFieldErrors(error);
    const first = Object.values(fieldErrors).find((message) => message);
    if (first) {
      return first;
    }
    return error.message || fallback;
  }
  return getApiErrorMessage(error, fallback);
}

/* ==================================================================
 * Registration action modal (approve / reject / cancel / attendance)
 * ================================================================== */

type RegistrationAction = 'approve' | 'reject' | 'cancel' | 'attendance';

interface RegistrationActionState {
  action: RegistrationAction;
  target: ActivityRegistrationItem;
}

const ACTION_COPY: Record<
  RegistrationAction,
  { title: string; submitLabel: string; successTitle: string; variant: BadgeVariant }
> = {
  approve: {
    title: '审核通过活动报名',
    submitLabel: '确认通过',
    successTitle: '报名已审核通过',
    variant: 'success',
  },
  reject: {
    title: '审核拒绝活动报名',
    submitLabel: '确认拒绝',
    successTitle: '报名已审核拒绝',
    variant: 'danger',
  },
  cancel: {
    title: '取消活动报名',
    submitLabel: '确认取消报名',
    successTitle: '报名已取消',
    variant: 'danger',
  },
  attendance: {
    title: '登记活动到场结果',
    submitLabel: '提交到场登记',
    successTitle: '到场结果已登记',
    variant: 'primary',
  },
};

type RegistrationMutationInput =
  | { action: 'approve'; id: number; review_note?: string }
  | { action: 'reject'; id: number; review_note: string }
  | { action: 'cancel'; id: number; cancel_reason: string }
  | { action: 'attendance'; id: number; result: 'attended' | 'no_show'; attendance_note?: string };

function RegistrationActionModal({
  state,
  onClose,
}: {
  state: RegistrationActionState | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const action = state?.action ?? 'approve';
  const target = state?.target ?? null;

  const [reviewNote, setReviewNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [attendanceResult, setAttendanceResult] = useState<'attended' | 'no_show'>('attended');
  const [attendanceNote, setAttendanceNote] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!state) {
      return;
    }
    setReviewNote('');
    setCancelReason('');
    setAttendanceResult('attended');
    setAttendanceNote('');
    setFormError('');
    setFieldErrors({});
  }, [state]);

  const mutation = useMutation({
    mutationFn: (input: RegistrationMutationInput) => {
      switch (input.action) {
        case 'approve':
          return adminApi.activities.approveRegistration(input.id, {
            review_note: input.review_note,
          });
        case 'reject':
          return adminApi.activities.rejectRegistration(input.id, {
            review_note: input.review_note,
          });
        case 'cancel':
          return adminApi.activities.cancelRegistration(input.id, {
            cancel_reason: input.cancel_reason,
          });
        case 'attendance':
          return adminApi.activities.recordAttendance(input.id, {
            result: input.result,
            attendance_note: input.attendance_note,
          });
      }
    },
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'activities'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      toast.success(ACTION_COPY[input.action].successTitle, target?.user_name);
      onClose();
    },
    onError: (error, input) => {
      setFieldErrors(mapApiFieldErrors(error));
      setFormError(
        extractErrorMessage(
          error,
          `${ACTION_COPY[input.action].title}失败，请稍后重试`,
        ),
      );
    },
  });

  const copy = ACTION_COPY[action];
  const pending = mutation.isPending;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) {
      return;
    }
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedReviewNote = reviewNote.trim();
    const trimmedCancelReason = cancelReason.trim();
    const trimmedAttendanceNote = attendanceNote.trim();

    if (action === 'reject' && !trimmedReviewNote) {
      nextErrors.review_note = '请填写拒绝原因';
    }
    if (action === 'cancel' && !trimmedCancelReason) {
      nextErrors.cancel_reason = '请填写取消原因';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }
    setFieldErrors({});

    switch (action) {
      case 'approve':
        mutation.mutate({
          action: 'approve',
          id: target.id,
          review_note: trimmedReviewNote || undefined,
        });
        break;
      case 'reject':
        mutation.mutate({
          action: 'reject',
          id: target.id,
          review_note: trimmedReviewNote,
        });
        break;
      case 'cancel':
        mutation.mutate({
          action: 'cancel',
          id: target.id,
          cancel_reason: trimmedCancelReason,
        });
        break;
      case 'attendance':
        mutation.mutate({
          action: 'attendance',
          id: target.id,
          result: attendanceResult,
          attendance_note: trimmedAttendanceNote || undefined,
        });
        break;
    }
  };

  const safeClose = () => {
    if (!pending) {
      onClose();
    }
  };

  return (
    <Modal
      open={Boolean(state)}
      onClose={safeClose}
      dismissible={!pending}
      size="md"
      title={copy.title}
      description={
        target
          ? `报名人 ${target.user_name || '—'} · 当前状态 ${
              REGISTRATION_STATUS_META[target.status]?.label ?? target.status
            }`
          : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={safeClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="activity-registration-action-form"
            variant={copy.variant === 'danger' ? 'danger' : 'primary'}
            loading={pending}
          >
            {copy.submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="activity-registration-action-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        {target ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              报名人：
              <span className="font-medium text-foreground">{target.user_name || '—'}</span>
            </span>
            {target.student_staff_no ? (
              <span className="font-mono">学号/工号：{target.student_staff_no}</span>
            ) : null}
            {target.phone ? (
              <span className="font-mono">电话：{target.phone}</span>
            ) : null}
          </div>
        ) : null}

        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
          >
            {formError}
          </div>
        ) : null}

        {action === 'approve' ? (
          <Textarea
            label="审核备注（选填）"
            value={reviewNote}
            onChange={(event) => setReviewNote(event.target.value)}
            placeholder="可填写通过说明或活动参与提示"
            maxLength={1000}
            error={fieldErrors.review_note}
            disabled={pending}
          />
        ) : null}

        {action === 'reject' ? (
          <Textarea
            label="拒绝原因"
            required
            value={reviewNote}
            onChange={(event) => {
              setReviewNote(event.target.value);
              if (fieldErrors.review_note) {
                setFieldErrors((prev) => ({ ...prev, review_note: '' }));
              }
            }}
            placeholder="请说明拒绝原因，该内容将同步通知报名用户"
            maxLength={1000}
            error={fieldErrors.review_note}
            disabled={pending}
          />
        ) : null}

        {action === 'cancel' ? (
          <Textarea
            label="取消原因"
            required
            value={cancelReason}
            onChange={(event) => {
              setCancelReason(event.target.value);
              if (fieldErrors.cancel_reason) {
                setFieldErrors((prev) => ({ ...prev, cancel_reason: '' }));
              }
            }}
            placeholder="请填写后台取消报名的原因，该内容将记入审计日志"
            maxLength={1000}
            error={fieldErrors.cancel_reason}
            disabled={pending}
          />
        ) : null}

        {action === 'attendance' ? (
          <>
            <Select
              label="到场结果"
              required
              value={attendanceResult}
              onChange={(event) =>
                setAttendanceResult(event.target.value as 'attended' | 'no_show')
              }
              disabled={pending}
              hint="到场结果仅支持已参加（attended）或已爽约（no_show），需在活动结束后登记。"
            >
              <option value="attended">已参加（attended）</option>
              <option value="no_show">已爽约（no_show）</option>
            </Select>
            <Textarea
              label="到场备注（选填）"
              value={attendanceNote}
              onChange={(event) => setAttendanceNote(event.target.value)}
              placeholder="可填写现场签到情况或补充说明"
              maxLength={1000}
              error={fieldErrors.attendance_note}
              disabled={pending}
            />
          </>
        ) : null}
      </form>
    </Modal>
  );
}

/* ==================================================================
 * Activity registrations page (web_21)
 * ================================================================== */

export function ActivityRegistrationsPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission } = useAuth();

  const activityId = Number(params.id ?? '');
  const validId = Number.isInteger(activityId) && activityId > 0;

  const canView = hasPermission('activity.registration_view');
  const canViewActivity = hasPermission('activity.view');
  const canReview = hasPermission('activity.review');
  const canCancel = hasPermission('activity.cancel');
  const canAttendance = hasPermission('activity.attendance');

  const [activeTab, setActiveTab] = useState<RegistrationTab>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [keywordInput, setKeywordInput] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [modalState, setModalState] = useState<RegistrationActionState | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admin', 'activities', 'detail', activityId],
    queryFn: () => adminApi.activities.get(activityId),
    enabled: canView && validId && canViewActivity,
  });

  const paramsKey = useMemo<ActivityRegistrationsParams>(
    () => ({
      page,
      page_size: pageSize,
      status: activeTab === 'all' ? undefined : activeTab,
      keyword: appliedKeyword || undefined,
    }),
    [page, pageSize, activeTab, appliedKeyword],
  );

  const registrationsQuery = useQuery({
    queryKey: ['admin', 'activities', 'registrations', activityId, paramsKey],
    queryFn: () => adminApi.activities.listRegistrations(activityId, paramsKey),
    enabled: canView && validId,
    placeholderData: keepPreviousData,
  });

  const backLink = (
    <Link
      to="/content"
      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground transition-state hover:text-foreground"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      返回科普内容管理
    </Link>
  );

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <ForbiddenState description="当前账号无权查看活动报名名单，请联系超级管理员开通 activity.registration_view 权限。" />
      </div>
    );
  }

  if (!validId) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <ErrorState
          title="活动编号无效"
          description="当前地址中的活动编号不合法，无法加载活动报名名单。"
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

  const detail = detailQuery.data;
  const summary = registrationsQuery.data?.summary;
  const items = registrationsQuery.data?.items ?? [];
  const pagination = registrationsQuery.data?.pagination;
  const refreshing = registrationsQuery.isFetching && !registrationsQuery.isPending;

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedKeyword(keywordInput.trim());
    setPage(1);
  };

  const handleResetFilters = () => {
    setKeywordInput('');
    setAppliedKeyword('');
    setActiveTab('all');
    setPage(1);
  };

  const handleTabChange = (tab: RegistrationTab) => {
    setActiveTab(tab);
    setPage(1);
  };

  const openAction = (action: RegistrationAction, target: ActivityRegistrationItem) => {
    setModalState({ action, target });
  };

  const headingTitle = detail?.title
    ? `${detail.title} · 报名名单`
    : '活动报名名单';

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-2">
          {backLink}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
              Activity Registrations · 活动报名名单
            </span>
            <h2 className="font-display text-[26px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[30px]">
              {headingTitle}
            </h2>
            <p className="text-xs leading-[18px] text-muted-foreground">
              {detail
                ? `活动 ID #${detail.id} · ${formatDateTime(detail.start_at)} 至 ${formatDateTime(
                    detail.end_at,
                  )} · ${detail.location || '地点待定'} · 容量 ${formatNumber(
                    detail.capacity,
                  )} 人`
                : `活动 ID #${activityId} · 审核报名、取消报名与登记到场结果`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            loading={refreshing}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void registrationsQuery.refetch()}
          >
            刷新名单
          </Button>
        </div>
      </section>

      {/* Summary */}
      {summary ? (
        <section
          aria-label="活动报名统计"
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
        >
          {[
            {
              label: '报名总数',
              value: formatNumber(summary.registration_total),
              tone: 'text-foreground',
            },
            {
              label: '待审核',
              value: formatNumber(summary.pending_review),
              tone: 'text-warning',
            },
            {
              label: '已通过',
              value: formatNumber(summary.approved),
              tone: 'text-success',
            },
            {
              label: '已参加',
              value: formatNumber(summary.attended),
              tone: 'text-primary',
            },
            {
              label: '已爽约',
              value: formatNumber(summary.no_show),
              tone: 'text-destructive',
            },
            {
              label: '已占用 / 剩余名额',
              value: `${formatNumber(summary.occupied)} / ${formatNumber(summary.remaining)}`,
              tone: 'text-foreground',
            },
          ].map((item) => (
            <Card key={item.label} className="p-4">
              <p className="text-xs font-medium leading-5 text-muted-foreground">
                {item.label}
              </p>
              <p
                className={`numeric-tabular mt-1.5 font-mono text-xl font-semibold leading-8 ${item.tone}`}
              >
                {item.value}
              </p>
            </Card>
          ))}
        </section>
      ) : null}

      <Card className="overflow-hidden">
        {/* Status tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 pt-4 sm:px-6">
          {REGISTRATION_TABS.map((tab) => {
            const isActive = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => handleTabChange(tab.value)}
                aria-pressed={isActive}
                className={
                  isActive
                    ? 'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 border-primary px-3 text-sm font-medium text-primary transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                    : 'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground transition-state hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                }
              >
                {tab.label}
                {isActive ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Keyword filter */}
        <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
          <form
            className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(240px,1fr)_auto] xl:max-w-2xl"
            onSubmit={handleSearch}
            noValidate
          >
            <Input
              label="搜索报名人"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="姓名 / 昵称 / 学号工号 / 手机号"
              leftIcon={Search}
              maxLength={100}
              containerClassName="justify-end"
            />
            <div className="flex items-end gap-2">
              <Button type="submit" leftIcon={<Search className="h-4 w-4" />}>
                查询
              </Button>
              <Button
                type="button"
                variant="outline"
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={handleResetFilters}
              >
                重置
              </Button>
            </div>
          </form>
        </div>

        {/* Table */}
        {registrationsQuery.isPending ? (
          <div className="p-4 sm:p-6">
            <LoadingState
              compact
              title="正在加载活动报名名单…"
              description="正在获取报名统计、申请人信息与审核状态。"
            />
          </div>
        ) : registrationsQuery.isError ? (
          <div className="p-4 sm:p-6">
            {registrationsQuery.error instanceof ApiError &&
            registrationsQuery.error.isForbidden ? (
              <ForbiddenState
                compact
                description="当前账号无权查看该活动报名名单，请联系超级管理员开通 activity.registration_view 权限。"
              />
            ) : (
              <ErrorState
                compact
                description={getApiErrorMessage(
                  registrationsQuery.error,
                  '活动报名名单加载失败，请稍后重试。',
                )}
                onRetry={() => void registrationsQuery.refetch()}
              />
            )}
          </div>
        ) : items.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              compact
              title="暂无符合条件的报名记录"
              description="可以切换报名状态标签、调整关键词或重置筛选条件后重新查询。"
              action={
                <Button variant="outline" size="sm" onClick={handleResetFilters}>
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
                      报名人
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      报名时间
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      状态
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      到场信息
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/70">
                  {items.map((item) => {
                    const meta = REGISTRATION_STATUS_META[item.status] ?? {
                      label: item.status_label ?? item.status,
                      variant: 'neutral' as BadgeVariant,
                    };
                    return (
                      <tr
                        key={item.id}
                        className="align-top transition-state hover:bg-surface-low/60"
                      >
                        <td className="px-4 py-3.5 sm:px-6">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              <UserRound
                                className="h-3.5 w-3.5 text-muted-foreground"
                                aria-hidden="true"
                              />
                              {item.user_name || '—'}
                            </span>
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                              {item.student_staff_no ? (
                                <span className="font-mono">{item.student_staff_no}</span>
                              ) : null}
                              {item.phone ? (
                                <span className="numeric-tabular inline-flex items-center gap-1 font-mono">
                                  <Phone
                                    className="h-3 w-3 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                  {item.phone}
                                </span>
                              ) : null}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              用户 ID #{item.user_id}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs text-foreground">
                            <Clock
                              className="h-3.5 w-3.5 text-muted-foreground"
                              aria-hidden="true"
                            />
                            {formatDateTime(item.registered_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={meta.variant} size="sm" dot>
                            {item.status_label ?? meta.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5">
                          {item.attended_at ? (
                            <div className="flex flex-col gap-1 text-xs">
                              <span className="numeric-tabular font-mono text-foreground">
                                {formatDateTime(item.attended_at)}
                              </span>
                              {item.attendance_note ? (
                                <span className="max-w-[220px] truncate text-muted-foreground">
                                  {item.attendance_note}
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 sm:px-6">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {item.status === 'pending_review' && canReview ? (
                              <>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                  onClick={() => openAction('approve', item)}
                                >
                                  通过
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<XCircle className="h-3.5 w-3.5" />}
                                  onClick={() => openAction('reject', item)}
                                >
                                  拒绝
                                </Button>
                              </>
                            ) : null}
                            {(item.status === 'pending_review' ||
                              item.status === 'approved') &&
                            canCancel ? (
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Ban className="h-3.5 w-3.5" />}
                                onClick={() => openAction('cancel', item)}
                              >
                                取消报名
                              </Button>
                            ) : null}
                            {item.status === 'approved' && canAttendance ? (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                                onClick={() => openAction('attendance', item)}
                              >
                                到场登记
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
                page={pagination.page}
                pageSize={pagination.page_size}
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

      <div className="flex items-start gap-2 rounded-md border border-outline-variant bg-surface-low/60 px-4 py-3 text-[11px] leading-4 text-muted-foreground">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          仅待审核报名可执行通过 / 拒绝；待审核或已通过报名可由后台取消并释放名额；到场结果需在活动结束后且仅针对已通过报名登记。
        </span>
      </div>

      <RegistrationActionModal state={modalState} onClose={() => setModalState(null)} />
    </div>
  );
}

export default ActivityRegistrationsPage;
