import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  adminApi,
  type ReservationArrivalCheckPayload,
  type VisitReservationItem,
  type VisitReservationListParams,
  type VisitReservationStatus,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { cn, formatDate, formatDateTime, formatNumber } from '../lib/utils';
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
 * Shared reservation status helpers (used by list + detail pages)
 * ================================================================== */

type ReservationDisplayStatus =
  | 'pending_review'
  | 'approved'
  | 'visited'
  | 'no_show'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export interface ReservationStatusMeta {
  key: ReservationDisplayStatus | string;
  label: string;
  variant: BadgeVariant;
}

export function getReservationDisplayStatus(
  item: Pick<VisitReservationItem, 'status' | 'arrival_result'>,
): string {
  if (item.status === 'completed') {
    return item.arrival_result === 'no_show' ? 'no_show' : 'visited';
  }
  return item.status;
}

export function reservationStatusMeta(
  item: Pick<VisitReservationItem, 'status' | 'arrival_result' | 'status_label'>,
): ReservationStatusMeta {
  const key = getReservationDisplayStatus(item);
  switch (key) {
    case 'pending_review':
      return { key, label: '待审核', variant: 'warning' };
    case 'approved':
      return { key, label: '已通过', variant: 'success' };
    case 'visited':
      return { key, label: '已到馆', variant: 'success' };
    case 'no_show':
      return { key, label: '未到馆', variant: 'danger' };
    case 'rejected':
      return { key, label: '已拒绝', variant: 'danger' };
    case 'cancelled':
      return { key, label: '已取消', variant: 'neutral' };
    case 'completed':
      return { key, label: item.status_label || '已完成', variant: 'success' };
    default:
      return { key, label: item.status_label || key, variant: 'neutral' };
  }
}

export function formatSlotTime(item: {
  slot_start_time?: string | null;
  slot_end_time?: string | null;
}): string {
  const start = item.slot_start_time ? item.slot_start_time.slice(0, 5) : '';
  const end = item.slot_end_time ? item.slot_end_time.slice(0, 5) : '';
  if (start && end) return `${start} - ${end}`;
  return start || end || '—';
}

/* ==================================================================
 * Reservation action modal (approve / reject / arrival-check / cancel)
 * ================================================================== */

export type ReservationAction = 'approve' | 'reject' | 'arrival' | 'cancel';

export interface ReservationActionContext {
  id: number;
  reservation_no: string;
  party_size: number;
  visit_date?: string | null;
  slot_name?: string | null;
  status?: VisitReservationStatus;
}

export interface ReservationModalState {
  action: ReservationAction;
  target: ReservationActionContext;
}

const RESERVATION_ACTION_COPY: Record<
  ReservationAction,
  { title: string; submitLabel: string; successTitle: string }
> = {
  approve: {
    title: '审核通过参观预约',
    submitLabel: '确认通过',
    successTitle: '预约已审核通过',
  },
  reject: {
    title: '审核拒绝参观预约',
    submitLabel: '确认拒绝',
    successTitle: '预约已审核拒绝',
  },
  arrival: {
    title: '人工到馆登记',
    submitLabel: '提交到馆登记',
    successTitle: '到馆登记已完成',
  },
  cancel: {
    title: '取消参观预约',
    submitLabel: '确认取消预约',
    successTitle: '预约已取消',
  },
};

type ReservationMutationInput =
  | { action: 'approve'; id: number; review_note?: string }
  | { action: 'reject'; id: number; review_note: string }
  | { action: 'arrival'; id: number; payload: ReservationArrivalCheckPayload }
  | { action: 'cancel'; id: number; cancel_reason: string };

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const fieldErrors = error.fieldErrors;
    if (fieldErrors) {
      const first = Object.values(fieldErrors).flat().find((message) => message);
      if (first) return first;
    }
    return error.message || fallback;
  }
  return getApiErrorMessage(error, fallback);
}

function extractFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.fieldErrors) {
    return {};
  }
  const mapped: Record<string, string> = {};
  Object.entries(error.fieldErrors).forEach(([key, messages]) => {
    const first = messages?.find((message) => message);
    if (first) mapped[key] = first;
  });
  return mapped;
}

export interface ReservationActionModalProps {
  state: ReservationModalState | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export function ReservationActionModal({
  state,
  onClose,
  onSuccess,
}: ReservationActionModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const action = state?.action ?? 'approve';
  const target = state?.target ?? null;

  const [reviewNote, setReviewNote] = useState('');
  const [arrivalResult, setArrivalResult] = useState<'attended' | 'no_show'>('attended');
  const [actualCount, setActualCount] = useState('');
  const [checkinNote, setCheckinNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!state) return;
    setReviewNote('');
    setArrivalResult('attended');
    setActualCount(String(Math.max(1, state.target.party_size || 1)));
    setCheckinNote('');
    setCancelReason('');
    setFormError('');
    setFieldErrors({});
  }, [state]);

  const mutation = useMutation({
    mutationFn: (input: ReservationMutationInput) => {
      switch (input.action) {
        case 'approve':
          return adminApi.visitReservations.approve(input.id, { review_note: input.review_note });
        case 'reject':
          return adminApi.visitReservations.reject(input.id, { review_note: input.review_note });
        case 'arrival':
          return adminApi.visitReservations.arrivalCheck(input.id, input.payload);
        case 'cancel':
          return adminApi.visitReservations.cancel(input.id, { cancel_reason: input.cancel_reason });
      }
    },
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'reservations'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      toast.success(RESERVATION_ACTION_COPY[input.action].successTitle, target?.reservation_no);
      onSuccess?.();
      onClose();
    },
    onError: (error, input) => {
      setFieldErrors(extractFieldErrors(error));
      setFormError(
        extractErrorMessage(
          error,
          `${RESERVATION_ACTION_COPY[input.action].title}失败，请稍后重试`,
        ),
      );
    },
  });

  const copy = RESERVATION_ACTION_COPY[action];
  const maxPartySize = target?.party_size ?? 0;
  const pending = mutation.isPending;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) return;
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedReviewNote = reviewNote.trim();
    const trimmedCheckinNote = checkinNote.trim();
    const trimmedCancelReason = cancelReason.trim();

    if (action === 'reject' && !trimmedReviewNote) {
      nextErrors.review_note = '请填写拒绝原因';
    }

    if (action === 'cancel' && !trimmedCancelReason) {
      nextErrors.cancel_reason = '请填写取消原因';
    }

    let parsedCount = 0;
    if (action === 'arrival') {
      const raw = actualCount.trim();
      if (raw === '' || !/^\d+$/.test(raw)) {
        nextErrors.actual_attendee_count = '实际到馆人数必须为非负整数';
      } else {
        parsedCount = Number(raw);
        if (arrivalResult === 'no_show' && parsedCount !== 0) {
          nextErrors.actual_attendee_count = '爽约时实际到馆人数必须为 0';
        } else if (arrivalResult === 'attended' && parsedCount < 1) {
          nextErrors.actual_attendee_count = '到馆时实际到馆人数至少为 1';
        } else if (arrivalResult === 'attended' && maxPartySize > 0 && parsedCount > maxPartySize) {
          nextErrors.actual_attendee_count = `实际到馆人数不能超过预约人数（${maxPartySize} 人）`;
        }
      }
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
        mutation.mutate({ action: 'reject', id: target.id, review_note: trimmedReviewNote });
        break;
      case 'arrival':
        mutation.mutate({
          action: 'arrival',
          id: target.id,
          payload: {
            arrival_result: arrivalResult,
            actual_attendee_count: parsedCount,
            checkin_note: trimmedCheckinNote || undefined,
          },
        });
        break;
      case 'cancel':
        mutation.mutate({
          action: 'cancel',
          id: target.id,
          cancel_reason: trimmedCancelReason,
        });
        break;
    }
  };

  const safeClose = () => {
    if (!pending) onClose();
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
          ? `预约编号 ${target.reservation_no}${target.visit_date ? ` · ${formatDate(target.visit_date)}` : ''}${target.slot_name ? ` · ${target.slot_name}` : ''}`
          : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={safeClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="reservation-action-form"
            variant={action === 'reject' || action === 'cancel' ? 'danger' : 'primary'}
            loading={pending}
          >
            {copy.submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="reservation-action-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        {target ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              预约人数：
              <span className="numeric-tabular font-medium text-foreground">
                {formatNumber(target.party_size)} 人
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              时段：<span className="font-medium text-foreground">{target.slot_name || '—'}</span>
            </span>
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
            placeholder="可填写通过说明或参观提示"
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
              if (fieldErrors.review_note) setFieldErrors((prev) => ({ ...prev, review_note: '' }));
            }}
            placeholder="请说明拒绝原因，该内容将同步通知预约人"
            maxLength={1000}
            error={fieldErrors.review_note}
            disabled={pending}
          />
        ) : null}

        {action === 'arrival' ? (
          <>
            <Select
              label="到馆核验结果"
              required
              value={arrivalResult}
              onChange={(event) => {
                const next = event.target.value as 'attended' | 'no_show';
                setArrivalResult(next);
                setFieldErrors((prev) => ({ ...prev, actual_attendee_count: '' }));
                if (next === 'no_show') {
                  setActualCount('0');
                } else if (actualCount.trim() === '' || actualCount.trim() === '0') {
                  setActualCount(String(Math.max(1, maxPartySize || 1)));
                }
              }}
              disabled={pending}
              hint="到馆后将标记为已到馆（visited）；爽约将标记为未到馆（no_show）"
            >
              <option value="attended">已到馆（visited）</option>
              <option value="no_show">未到馆 / 爽约（no_show）</option>
            </Select>

            <Input
              label="实际到馆人数"
              type="number"
              inputMode="numeric"
              min={0}
              max={arrivalResult === 'no_show' ? 0 : Math.max(maxPartySize, 1)}
              step={1}
              required
              value={actualCount}
              onChange={(event) => {
                setActualCount(event.target.value);
                if (fieldErrors.actual_attendee_count) {
                  setFieldErrors((prev) => ({ ...prev, actual_attendee_count: '' }));
                }
              }}
              disabled={pending || arrivalResult === 'no_show'}
              error={fieldErrors.actual_attendee_count}
              hint={
                arrivalResult === 'no_show'
                  ? '爽约时实际到馆人数固定为 0。'
                  : `预约人数 ${formatNumber(maxPartySize)} 人，实际到馆人数须在 1 至 ${formatNumber(maxPartySize)} 人之间。`
              }
            />

            <Textarea
              label="到馆备注（选填）"
              value={checkinNote}
              onChange={(event) => setCheckinNote(event.target.value)}
              placeholder="可填写现场核验情况或补充说明"
              maxLength={1000}
              error={fieldErrors.checkin_note}
              disabled={pending}
            />
          </>
        ) : null}

        {action === 'cancel' ? (
          <Textarea
            label="取消原因"
            required
            value={cancelReason}
            onChange={(event) => {
              setCancelReason(event.target.value);
              if (fieldErrors.cancel_reason) setFieldErrors((prev) => ({ ...prev, cancel_reason: '' }));
            }}
            placeholder="请填写后台取消预约的原因，该内容将记入审计日志"
            maxLength={1000}
            error={fieldErrors.cancel_reason}
            disabled={pending}
          />
        ) : null}
      </form>
    </Modal>
  );
}

/* ==================================================================
 * Reservations list page (web_3 + web_15)
 * ================================================================== */

type ReservationTab =
  | 'all'
  | 'pending_review'
  | 'approved'
  | 'visited'
  | 'no_show'
  | 'rejected'
  | 'cancelled';

const RESERVATION_TABS: Array<{ value: ReservationTab; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'pending_review', label: '待审核' },
  { value: 'approved', label: '已通过' },
  { value: 'visited', label: '已到馆' },
  { value: 'no_show', label: '未到馆' },
  { value: 'rejected', label: '已拒绝' },
  { value: 'cancelled', label: '已取消' },
];

interface AppliedFilters {
  keyword: string;
  dateFrom: string;
  dateTo: string;
}

const EMPTY_FILTERS: AppliedFilters = { keyword: '', dateFrom: '', dateTo: '' };

function buildListParams(
  tab: ReservationTab,
  filters: AppliedFilters,
  page: number,
  pageSize: number,
): VisitReservationListParams {
  const params: VisitReservationListParams = {
    page,
    page_size: pageSize,
  };

  if (tab === 'visited' || tab === 'no_show') {
    // Backend stores completed visits as `completed` with an arrival_result field.
    params.status = 'completed';
  } else if (tab !== 'all') {
    params.status = tab as VisitReservationStatus;
  }

  if (filters.keyword) params.keyword = filters.keyword;
  if (filters.dateFrom) params.visit_date_from = filters.dateFrom;
  if (filters.dateTo) params.visit_date_to = filters.dateTo;

  return params;
}

export function ReservationsPage() {
  const { hasPermission } = useAuth();

  const canView = hasPermission('visit_reservation.view');
  const canReview = hasPermission('visit_reservation.review');
  const canCancel = hasPermission('visit_reservation.cancel');
  const canArrivalCheck = hasPermission('visit_reservation.arrival_check');

  const [activeTab, setActiveTab] = useState<ReservationTab>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [keywordInput, setKeywordInput] = useState('');
  const [dateFromInput, setDateFromInput] = useState('');
  const [dateToInput, setDateToInput] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [filterError, setFilterError] = useState('');
  const [modalState, setModalState] = useState<ReservationModalState | null>(null);

  const params = useMemo(
    () => buildListParams(activeTab, appliedFilters, page, pageSize),
    [activeTab, appliedFilters, page, pageSize],
  );

  const reservationsQuery = useQuery({
    queryKey: ['admin', 'reservations', 'list', params],
    queryFn: () => adminApi.visitReservations.list(params),
    enabled: canView,
    placeholderData: (previous) => previous,
  });

  const rawItems = reservationsQuery.data?.items ?? [];
  const items = useMemo(() => {
    if (activeTab === 'visited') {
      return rawItems.filter((item) => getReservationDisplayStatus(item) === 'visited');
    }
    if (activeTab === 'no_show') {
      return rawItems.filter((item) => getReservationDisplayStatus(item) === 'no_show');
    }
    return rawItems;
  }, [activeTab, rawItems]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextFrom = dateFromInput.trim();
    const nextTo = dateToInput.trim();
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setFilterError('参观开始日期不能晚于结束日期');
      return;
    }
    setFilterError('');
    setAppliedFilters({
      keyword: keywordInput.trim(),
      dateFrom: nextFrom,
      dateTo: nextTo,
    });
    setPage(1);
  };

  const handleResetFilters = () => {
    setKeywordInput('');
    setDateFromInput('');
    setDateToInput('');
    setAppliedFilters(EMPTY_FILTERS);
    setFilterError('');
    setPage(1);
  };

  const handleTabChange = (tab: ReservationTab) => {
    setActiveTab(tab);
    setPage(1);
  };

  const handleRefresh = () => {
    void reservationsQuery.refetch();
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  const openModal = (action: ReservationAction, item: VisitReservationItem) => {
    setModalState({
      action,
      target: {
        id: item.id,
        reservation_no: item.reservation_no,
        party_size: item.party_size,
        visit_date: item.visit_date,
        slot_name: item.slot_name,
        status: item.status,
      },
    });
  };

  if (!canView) {
    return (
      <ForbiddenState description="当前账号无权查看参观预约列表，请联系超级管理员开通 visit_reservation.view 权限。" />
    );
  }

  const pagination = reservationsQuery.data?.pagination;
  const refreshing = reservationsQuery.isFetching && !reservationsQuery.isPending;

  return (
    <div className="flex flex-col gap-6">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Visit Reservations · 参观预约管理
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            参观预约审核与到馆登记
          </h2>
          <p className="max-w-2xl text-sm leading-[22px] text-muted-foreground">
            按状态、参观日期与关键词检索预约申请，办理审核、取消及人工到馆核验，实时同步小程序端名额。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            loading={refreshing}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={handleRefresh}
          >
            刷新列表
          </Button>
        </div>
      </section>

      <Card>
        {/* Status tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 pt-4 sm:px-6">
          {RESERVATION_TABS.map((tab) => {
            const isActive = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => handleTabChange(tab.value)}
                aria-pressed={isActive}
                className={cn(
                  'relative -mb-px inline-flex h-10 items-center gap-1.5 rounded-t-md border-b-2 px-3 text-sm font-medium transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
                {isActive ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
          <form
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_minmax(160px,1fr)_minmax(160px,1fr)_auto]"
            onSubmit={handleSearch}
            noValidate
          >
            <Input
              label="关键词"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="预约编号 / 联系人 / 联系电话"
              leftIcon={Search}
              maxLength={100}
              containerClassName="justify-end"
            />
            <Input
              label="参观开始日期"
              type="date"
              value={dateFromInput}
              onChange={(event) => {
                setDateFromInput(event.target.value);
                if (filterError) setFilterError('');
              }}
              containerClassName="justify-end"
            />
            <Input
              label="参观结束日期"
              type="date"
              value={dateToInput}
              onChange={(event) => {
                setDateToInput(event.target.value);
                if (filterError) setFilterError('');
              }}
              error={filterError || undefined}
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
                onClick={handleResetFilters}
              >
                重置
              </Button>
            </div>
          </form>
        </div>

        {/* Table area */}
        {reservationsQuery.isPending ? (
          <div className="p-4 sm:p-6">
            <LoadingState compact title="正在加载参观预约…" description="正在获取预约审核与到馆记录。" />
          </div>
        ) : reservationsQuery.isError ? (
          reservationsQuery.error instanceof ApiError && reservationsQuery.error.isForbidden ? (
            <div className="p-4 sm:p-6">
              <ForbiddenState description="当前账号无权查看参观预约列表，请联系超级管理员开通权限。" />
            </div>
          ) : (
            <div className="p-4 sm:p-6">
              <ErrorState
                description={
                  reservationsQuery.error instanceof ApiError
                    ? reservationsQuery.error.message
                    : '参观预约列表加载失败，请稍后重试。'
                }
                onRetry={() => void reservationsQuery.refetch()}
              />
            </div>
          )
        ) : items.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              title="暂无符合条件的参观预约"
              description="可以切换状态标签、调整参观日期范围或更换关键词后重新查询。"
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
              <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                      预约编号
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      参观日期与时段
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      联系人
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      预约人数
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      实际到馆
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
                  {items.map((item) => {
                    const meta = reservationStatusMeta(item);
                    const isPendingReview = item.status === 'pending_review';
                    const isApproved = item.status === 'approved';
                    const canCancelThis = isPendingReview || isApproved;

                    return (
                      <tr key={item.id} className="align-top transition-state hover:bg-surface-low/60">
                        <td className="px-4 py-3.5 sm:px-6">
                          <Link
                            to={`/reservations/${item.id}`}
                            className="font-mono text-xs font-semibold text-primary underline-offset-4 hover:underline"
                          >
                            {item.reservation_no}
                          </Link>
                          <p className="numeric-tabular mt-1 text-[11px] text-muted-foreground">
                            提交于 {formatDateTime(item.created_at)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              <CalendarClock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              {formatDate(item.visit_date)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {item.slot_name || '未记录时段'}
                              <span className="numeric-tabular ml-1.5 font-mono text-[11px]">
                                {formatSlotTime(item)}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              <UserRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                              {item.contact_name || '—'}
                            </span>
                            <span className="numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                              <Phone className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                              {item.contact_phone || '—'}
                            </span>
                          </div>
                        </td>
                        <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px] font-medium text-foreground">
                          {formatNumber(item.party_size)}
                        </td>
                        <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px]">
                          {item.actual_attendee_count !== null &&
                          item.actual_attendee_count !== undefined ? (
                            <span className="font-medium text-foreground">
                              {formatNumber(item.actual_attendee_count)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-start gap-1">
                            <Badge variant={meta.variant} size="sm" dot>
                              {meta.label}
                            </Badge>
                            {item.arrival_result_label && item.status === 'completed' ? (
                              <span className="text-[11px] text-muted-foreground">
                                {item.arrival_result_label}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 sm:px-6">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Link
                              to={`/reservations/${item.id}`}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-outline-variant bg-card px-3 text-xs font-medium text-foreground shadow-card transition-state hover:bg-surface-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              详情
                            </Link>

                            {isPendingReview && canReview ? (
                              <>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                  onClick={() => openModal('approve', item)}
                                >
                                  通过
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  leftIcon={<XCircle className="h-3.5 w-3.5" />}
                                  onClick={() => openModal('reject', item)}
                                >
                                  拒绝
                                </Button>
                              </>
                            ) : null}

                            {isApproved && canArrivalCheck ? (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                                onClick={() => openModal('arrival', item)}
                              >
                                到馆登记
                              </Button>
                            ) : null}

                            {canCancelThis && canCancel ? (
                              <Button
                                variant="outline"
                                size="sm"
                                leftIcon={<Ban className="h-3.5 w-3.5" />}
                                onClick={() => openModal('cancel', item)}
                              >
                                取消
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
                onPageSizeChange={handlePageSizeChange}
              />
            ) : null}
          </>
        )}
      </Card>

      {activeTab === 'visited' || activeTab === 'no_show' ? (
        <p className="text-[11px] leading-4 text-muted-foreground">
          说明：已完成预约按到馆核验结果区分“已到馆（visited）”与“未到馆（no_show）”，列表在当前完成记录页内按核验结果筛选展示。
        </p>
      ) : null}

      <ReservationActionModal state={modalState} onClose={() => setModalState(null)} />
    </div>
  );
}

export default ReservationsPage;
