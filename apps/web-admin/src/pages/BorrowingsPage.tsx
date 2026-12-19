import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  adminApi,
  type BorrowingItem,
  type BorrowingLendPayload,
  type BorrowingListParams,
  type BorrowingReturnPayload,
  type BorrowingStatus,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { formatDate, formatDateTime, formatNumber } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';

/* ==================================================================
 * Shared borrowing status helpers (used by list + detail pages)
 * ================================================================== */

const BORROWING_STATUS_META: Record<
  BorrowingStatus,
  { label: string; variant: BadgeVariant }
> = {
  pending_review: { label: '待审核', variant: 'warning' },
  pending_lend: { label: '待借出', variant: 'primary' },
  borrowed: { label: '借用中', variant: 'primary' },
  partially_returned: { label: '部分归还', variant: 'secondary' },
  returned: { label: '已归还', variant: 'success' },
  rejected: { label: '已拒绝', variant: 'danger' },
  cancelled: { label: '已取消', variant: 'neutral' },
};

export interface BorrowingStatusMeta {
  label: string;
  variant: BadgeVariant;
}

export function borrowingStatusMeta(
  status: BorrowingStatus,
  statusLabel?: string,
): BorrowingStatusMeta {
  const meta = BORROWING_STATUS_META[status];
  if (meta) {
    return { label: statusLabel || meta.label, variant: meta.variant };
  }
  return { label: statusLabel || status, variant: 'neutral' };
}

export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ==================================================================
 * Borrowing action modal (approve / reject / lend / return / cancel)
 * ================================================================== */

export type BorrowingAction = 'approve' | 'reject' | 'lend' | 'return' | 'cancel';

export interface BorrowingActionContext {
  id: number;
  borrowing_no: string;
  request_quantity?: number;
  actual_quantity?: number;
  remaining_quantity?: number;
  status?: BorrowingStatus;
  specimen_name?: string;
  applicant_name?: string;
}

export interface BorrowingModalState {
  action: BorrowingAction;
  target: BorrowingActionContext;
}

const BORROWING_ACTION_COPY: Record<
  BorrowingAction,
  { title: string; submitLabel: string; successTitle: string }
> = {
  approve: {
    title: '审核通过借用申请',
    submitLabel: '确认通过',
    successTitle: '借用申请已审核通过',
  },
  reject: {
    title: '审核拒绝借用申请',
    submitLabel: '确认拒绝',
    successTitle: '借用申请已拒绝',
  },
  lend: {
    title: '实际借出登记（A-BRW-07）',
    submitLabel: '确认登记借出',
    successTitle: '实际借出登记成功',
  },
  return: {
    title: '归还验收登记（A-BRW-08）',
    submitLabel: '确认归还验收',
    successTitle: '归还验收登记成功',
  },
  cancel: {
    title: '取消借用申请',
    submitLabel: '确认取消申请',
    successTitle: '借用申请已取消',
  },
};

type BorrowingMutationInput =
  | { action: 'approve'; id: number; review_note?: string }
  | { action: 'reject'; id: number; review_note: string }
  | { action: 'lend'; id: number; payload: BorrowingLendPayload }
  | { action: 'return'; id: number; payload: BorrowingReturnPayload }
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

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function nowLocalDateTimeValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(
    now.getHours(),
  )}:${pad2(now.getMinutes())}`;
}

function toDatePayload(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace('T', ' ')}:00`;
  }
  return trimmed;
}

function parseNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 0) {
    return null;
  }
  return value;
}

export interface BorrowingActionModalProps {
  state: BorrowingModalState | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export function BorrowingActionModal({
  state,
  onClose,
  onSuccess,
}: BorrowingActionModalProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const action = state?.action ?? 'approve';
  const target = state?.target ?? null;

  const [reviewNote, setReviewNote] = useState('');
  const [actualQuantity, setActualQuantity] = useState('');
  const [lentAt, setLentAt] = useState('');
  const [lendRemark, setLendRemark] = useState('');
  const [goodQuantity, setGoodQuantity] = useState('');
  const [damagedQuantity, setDamagedQuantity] = useState('0');
  const [lostQuantity, setLostQuantity] = useState('0');
  const [returnedAt, setReturnedAt] = useState('');
  const [anomalyNote, setAnomalyNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!state) return;
    const requestQty = state.target.request_quantity ?? 0;
    const remaining = Math.max(
      0,
      state.target.remaining_quantity ?? state.target.actual_quantity ?? 0,
    );
    setReviewNote('');
    setActualQuantity(requestQty > 0 ? String(requestQty) : '');
    setLentAt(nowLocalDateTimeValue());
    setLendRemark('');
    setGoodQuantity(remaining > 0 ? String(remaining) : '');
    setDamagedQuantity('0');
    setLostQuantity('0');
    setReturnedAt(nowLocalDateTimeValue());
    setAnomalyNote('');
    setCancelReason('');
    setFormError('');
    setFieldErrors({});
  }, [state]);

  const mutation = useMutation({
    mutationFn: async (input: BorrowingMutationInput): Promise<unknown> => {
      switch (input.action) {
        case 'approve':
          return adminApi.borrowings.approve(input.id, { review_note: input.review_note });
        case 'reject':
          return adminApi.borrowings.reject(input.id, { review_note: input.review_note });
        case 'lend':
          return adminApi.borrowings.lend(input.id, input.payload);
        case 'return':
          return adminApi.borrowings.acceptReturn(input.id, input.payload);
        case 'cancel':
          return adminApi.borrowings.cancel(input.id, { cancel_reason: input.cancel_reason });
      }
    },
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'borrowings'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
      toast.success(BORROWING_ACTION_COPY[input.action].successTitle, target?.borrowing_no);
      onSuccess?.();
      onClose();
    },
    onError: (error, input) => {
      setFieldErrors(extractFieldErrors(error));
      setFormError(
        extractErrorMessage(
          error,
          `${BORROWING_ACTION_COPY[input.action].title}失败，请稍后重试`,
        ),
      );
    },
  });

  const copy = BORROWING_ACTION_COPY[action];
  const pending = mutation.isPending;

  const damagedCount = parseNonNegativeInt(damagedQuantity) ?? 0;
  const lostCount = parseNonNegativeInt(lostQuantity) ?? 0;
  const hasAnomaly = damagedCount + lostCount > 0;
  const returnTotalPreview = (parseNonNegativeInt(goodQuantity) ?? 0) + damagedCount + lostCount;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!target) return;
    setFormError('');
    const nextErrors: Record<string, string> = {};
    const trimmedReviewNote = reviewNote.trim();
    const trimmedCancelReason = cancelReason.trim();

    if (action === 'reject' && !trimmedReviewNote) {
      nextErrors.review_note = '请填写拒绝原因';
    }
    if (action === 'cancel' && !trimmedCancelReason) {
      nextErrors.cancel_reason = '请填写取消原因';
    }

    let lendQuantity = 0;
    if (action === 'lend') {
      const parsed = parseNonNegativeInt(actualQuantity);
      if (parsed === null || parsed < 1) {
        nextErrors.actual_quantity = '实际借出数量必须为正整数';
      } else if (
        target.request_quantity !== undefined &&
        parsed > target.request_quantity
      ) {
        nextErrors.actual_quantity = `实际借出数量不得超过申请数量（${formatNumber(target.request_quantity)} 件）`;
      } else {
        lendQuantity = parsed;
      }
      if (!lentAt.trim()) {
        nextErrors.lent_at = '请选择借出时间';
      }
    }

    let returnGood = 0;
    let returnDamaged = 0;
    let returnLost = 0;
    if (action === 'return') {
      const parsedGood = parseNonNegativeInt(goodQuantity);
      const parsedDamaged = parseNonNegativeInt(damagedQuantity);
      const parsedLost = parseNonNegativeInt(lostQuantity);
      if (parsedGood === null) {
        nextErrors.good_quantity = '完好归还数量必须为非负整数';
      } else {
        returnGood = parsedGood;
      }
      if (parsedDamaged === null) {
        nextErrors.damaged_quantity = '损坏数量必须为非负整数';
      } else {
        returnDamaged = parsedDamaged;
      }
      if (parsedLost === null) {
        nextErrors.lost_quantity = '丢失数量必须为非负整数';
      } else {
        returnLost = parsedLost;
      }
      if (!returnedAt.trim()) {
        nextErrors.returned_at = '请选择归还时间';
      }
      if (
        parsedGood !== null &&
        parsedDamaged !== null &&
        parsedLost !== null
      ) {
        const total = parsedGood + parsedDamaged + parsedLost;
        if (total <= 0) {
          nextErrors.good_quantity = '归还数量合计必须大于 0';
        }
        const remaining = target.remaining_quantity ?? target.actual_quantity;
        if (remaining !== undefined && total > remaining) {
          nextErrors.good_quantity = `归还数量合计不得超过剩余未还数量（${formatNumber(remaining)} 件）`;
        }
        if (parsedDamaged + parsedLost > 0 && !anomalyNote.trim()) {
          nextErrors.anomaly_note = '存在损坏或丢失时，必须填写异常说明';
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
      case 'lend':
        mutation.mutate({
          action: 'lend',
          id: target.id,
          payload: {
            actual_quantity: lendQuantity,
            lent_at: toDatePayload(lentAt),
            remark: lendRemark.trim() || undefined,
          },
        });
        break;
      case 'return':
        mutation.mutate({
          action: 'return',
          id: target.id,
          payload: {
            good_quantity: returnGood,
            damaged_quantity: returnDamaged,
            lost_quantity: returnLost,
            returned_at: toDatePayload(returnedAt),
            anomaly_note: anomalyNote.trim() || undefined,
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
      size={action === 'return' ? 'lg' : 'md'}
      title={copy.title}
      description={
        target
          ? `借用编号 ${target.borrowing_no}${target.specimen_name ? ` · ${target.specimen_name}` : ''}`
          : undefined
      }
      footer={
        <>
          <Button variant="outline" onClick={safeClose} disabled={pending}>
            取消
          </Button>
          <Button
            type="submit"
            form="borrowing-action-form"
            variant={action === 'reject' || action === 'cancel' ? 'danger' : 'primary'}
            loading={pending}
          >
            {copy.submitLabel}
          </Button>
        </>
      }
    >
      <form
        id="borrowing-action-form"
        className="flex flex-col gap-4"
        onSubmit={handleSubmit}
        noValidate
      >
        {target ? (
          <div className="grid grid-cols-1 gap-2 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs text-muted-foreground sm:grid-cols-2">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              申请人：
              <span className="font-medium text-foreground">{target.applicant_name || '—'}</span>
            </span>
            <span className="numeric-tabular inline-flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              申请数量：
              <span className="font-medium text-foreground">
                {target.request_quantity !== undefined
                  ? `${formatNumber(target.request_quantity)} 件`
                  : '—'}
              </span>
            </span>
            {action === 'return' ? (
              <span className="numeric-tabular inline-flex items-center gap-1.5 sm:col-span-2">
                <RotateCcw className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                剩余未还：
                <span className="font-medium text-foreground">
                  {target.remaining_quantity !== undefined
                    ? `${formatNumber(target.remaining_quantity)} 件`
                    : '—'}
                </span>
              </span>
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
            placeholder="可填写审核说明或借出注意事项"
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
            placeholder="请说明拒绝原因，该内容将同步通知申请人"
            maxLength={1000}
            error={fieldErrors.review_note}
            disabled={pending}
          />
        ) : null}

        {action === 'lend' ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="实际借出数量"
                type="number"
                inputMode="numeric"
                min={1}
                max={target?.request_quantity}
                step={1}
                required
                value={actualQuantity}
                onChange={(event) => {
                  setActualQuantity(event.target.value);
                  if (fieldErrors.actual_quantity) {
                    setFieldErrors((prev) => ({ ...prev, actual_quantity: '' }));
                  }
                }}
                disabled={pending}
                error={fieldErrors.actual_quantity}
                hint={
                  target?.request_quantity !== undefined
                    ? `申请数量 ${formatNumber(target.request_quantity)} 件，不得超过申请数量与可借库存。`
                    : '实际借出数量将同步扣减可借库存。'
                }
              />
              <Input
                label="借出时间"
                type="datetime-local"
                required
                value={lentAt}
                onChange={(event) => {
                  setLentAt(event.target.value);
                  if (fieldErrors.lent_at) setFieldErrors((prev) => ({ ...prev, lent_at: '' }));
                }}
                disabled={pending}
                error={fieldErrors.lent_at}
              />
            </div>
            <Textarea
              label="借出备注（选填）"
              value={lendRemark}
              onChange={(event) => setLendRemark(event.target.value)}
              placeholder="可填写经办说明、交接情况等"
              maxLength={1000}
              error={fieldErrors.remark}
              disabled={pending}
            />
          </>
        ) : null}

        {action === 'return' ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="完好归还数量"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={goodQuantity}
                onChange={(event) => {
                  setGoodQuantity(event.target.value);
                  if (fieldErrors.good_quantity) {
                    setFieldErrors((prev) => ({ ...prev, good_quantity: '' }));
                  }
                }}
                disabled={pending}
                error={fieldErrors.good_quantity}
              />
              <Input
                label="损坏数量"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={damagedQuantity}
                onChange={(event) => {
                  setDamagedQuantity(event.target.value);
                  if (fieldErrors.damaged_quantity) {
                    setFieldErrors((prev) => ({ ...prev, damaged_quantity: '' }));
                  }
                  if (fieldErrors.anomaly_note) {
                    setFieldErrors((prev) => ({ ...prev, anomaly_note: '' }));
                  }
                }}
                disabled={pending}
                error={fieldErrors.damaged_quantity}
              />
              <Input
                label="丢失数量"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={lostQuantity}
                onChange={(event) => {
                  setLostQuantity(event.target.value);
                  if (fieldErrors.lost_quantity) {
                    setFieldErrors((prev) => ({ ...prev, lost_quantity: '' }));
                  }
                  if (fieldErrors.anomaly_note) {
                    setFieldErrors((prev) => ({ ...prev, anomaly_note: '' }));
                  }
                }}
                disabled={pending}
                error={fieldErrors.lost_quantity}
              />
            </div>

            <Input
              label="归还时间"
              type="datetime-local"
              required
              value={returnedAt}
              onChange={(event) => {
                setReturnedAt(event.target.value);
                if (fieldErrors.returned_at) {
                  setFieldErrors((prev) => ({ ...prev, returned_at: '' }));
                }
              }}
              disabled={pending}
              error={fieldErrors.returned_at}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2 text-xs">
              <span className="text-muted-foreground">
                本次归还合计：
                <span className="numeric-tabular ml-1 font-mono font-semibold text-foreground">
                  {formatNumber(returnTotalPreview)} 件
                </span>
              </span>
              {target?.remaining_quantity !== undefined ? (
                <span className="numeric-tabular text-muted-foreground">
                  剩余未还上限 {formatNumber(target.remaining_quantity)} 件
                </span>
              ) : null}
            </div>

            {hasAnomaly ? (
              <div className="flex items-start gap-2 rounded-md border border-warning/25 bg-warning-container/70 px-3 py-2.5 text-xs leading-5 text-on-warning-container">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>存在损坏或丢失时需填写异常说明，系统将自动生成库存异常记录。</span>
              </div>
            ) : null}

            <Textarea
              label="异常说明（损坏或丢失时必填）"
              required={hasAnomaly}
              value={anomalyNote}
              onChange={(event) => {
                setAnomalyNote(event.target.value);
                if (fieldErrors.anomaly_note) {
                  setFieldErrors((prev) => ({ ...prev, anomaly_note: '' }));
                }
              }}
              placeholder="请描述损坏或丢失的具体情况，便于后续异常处理"
              maxLength={1000}
              error={fieldErrors.anomaly_note}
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
              if (fieldErrors.cancel_reason) {
                setFieldErrors((prev) => ({ ...prev, cancel_reason: '' }));
              }
            }}
            placeholder="请填写后台取消借用申请的原因，该内容将记入审计日志"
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
 * Borrowings list page (web_4 + web_12)
 * ================================================================== */

type BorrowingTab =
  | 'all'
  | 'pending_review'
  | 'pending_lend'
  | 'lent'
  | 'partially_returned'
  | 'overdue'
  | 'returned'
  | 'rejected'
  | 'cancelled';

const BORROWING_TABS: Array<{ value: BorrowingTab; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'pending_review', label: '待审核' },
  { value: 'pending_lend', label: '待借出' },
  { value: 'lent', label: '借用中' },
  { value: 'partially_returned', label: '部分归还' },
  { value: 'overdue', label: '已逾期' },
  { value: 'returned', label: '已归还' },
  { value: 'rejected', label: '已拒绝' },
  { value: 'cancelled', label: '已取消' },
];

function buildBorrowingListParams(
  tab: BorrowingTab,
  keyword: string,
  page: number,
  pageSize: number,
): BorrowingListParams {
  const params: BorrowingListParams = {
    page,
    page_size: pageSize,
  };

  if (tab === 'lent') {
    params.status = 'borrowed';
  } else if (tab === 'overdue') {
    params.overdue = 1;
  } else if (tab !== 'all') {
    params.status = tab as BorrowingStatus;
  }

  if (keyword) params.keyword = keyword;

  return params;
}

function actualQuantityOf(item: BorrowingItem): number {
  const extended = item as BorrowingItem & { actual_lent_quantity?: number };
  return extended.actual_lent_quantity ?? item.actual_quantity ?? 0;
}

export function BorrowingsPage() {
  const { hasPermission } = useAuth();

  const canView = hasPermission('borrowing.view');
  const canReview = hasPermission('borrowing.review');
  const canCancel = hasPermission('borrowing.cancel');
  const canLend = hasPermission('borrowing.lend');
  const canReturn = hasPermission('borrowing.return');

  const [activeTab, setActiveTab] = useState<BorrowingTab>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [keywordInput, setKeywordInput] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [modalState, setModalState] = useState<BorrowingModalState | null>(null);

  const params = useMemo(
    () => buildBorrowingListParams(activeTab, appliedKeyword, page, pageSize),
    [activeTab, appliedKeyword, page, pageSize],
  );

  const borrowingsQuery = useQuery({
    queryKey: ['admin', 'borrowings', 'list', params],
    queryFn: () => adminApi.borrowings.list(params),
    enabled: canView,
    placeholderData: (previous) => previous,
  });

  const items = borrowingsQuery.data?.items ?? [];
  const pagination = borrowingsQuery.data?.pagination;
  const refreshing = borrowingsQuery.isFetching && !borrowingsQuery.isPending;

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAppliedKeyword(keywordInput.trim());
    setPage(1);
  };

  const handleReset = () => {
    setKeywordInput('');
    setAppliedKeyword('');
    setPage(1);
  };

  const handleTabChange = (tab: BorrowingTab) => {
    setActiveTab(tab);
    setPage(1);
  };

  const handlePageSizeChange = (nextPageSize: number) => {
    setPageSize(nextPageSize);
    setPage(1);
  };

  const openModal = (action: BorrowingAction, item: BorrowingItem) => {
    setModalState({
      action,
      target: {
        id: item.id,
        borrowing_no: item.borrowing_no,
        request_quantity: item.request_quantity,
        actual_quantity: actualQuantityOf(item),
        remaining_quantity: item.remaining_quantity,
        status: item.status,
        specimen_name: item.specimen_name,
        applicant_name: item.applicant_name,
      },
    });
  };

  if (!canView) {
    return (
      <ForbiddenState description="当前账号无权查看标本借用列表，请联系超级管理员开通 borrowing.view 权限。" />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Specimen Borrowing · 标本借用管理
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            标本借用审核、借出与归还验收
          </h2>
          <p className="max-w-2xl text-sm leading-[22px] text-muted-foreground">
            统一受理教学与科研借用申请，登记实际借出并扣减库存，办理部分或全部归还及损坏、丢失异常登记。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            loading={refreshing}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void borrowingsQuery.refetch()}
          >
            刷新列表
          </Button>
        </div>
      </section>

      <Card>
        {/* Status tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-outline-variant px-4 pt-4 sm:px-6">
          {BORROWING_TABS.map((tab) => {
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

        {/* Keyword filters */}
        <div className="border-b border-outline-variant px-4 py-4 sm:px-6">
          <form
            className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(240px,1fr)_auto] xl:max-w-2xl"
            onSubmit={handleSearch}
            noValidate
          >
            <Input
              label="关键词"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="借用编号 / 申请人 / 联系电话 / 标本名称"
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
                onClick={handleReset}
              >
                重置
              </Button>
            </div>
          </form>
        </div>

        {/* Table area */}
        {borrowingsQuery.isPending ? (
          <div className="p-4 sm:p-6">
            <LoadingState compact title="正在加载标本借用申请…" description="正在获取借用审核、借出与归还记录。" />
          </div>
        ) : borrowingsQuery.isError ? (
          borrowingsQuery.error instanceof ApiError && borrowingsQuery.error.isForbidden ? (
            <div className="p-4 sm:p-6">
              <ForbiddenState description="当前账号无权查看标本借用列表，请联系超级管理员开通权限。" />
            </div>
          ) : (
            <div className="p-4 sm:p-6">
              <ErrorState
                description={
                  borrowingsQuery.error instanceof ApiError
                    ? borrowingsQuery.error.message
                    : '标本借用列表加载失败，请稍后重试。'
                }
                onRetry={() => void borrowingsQuery.refetch()}
              />
            </div>
          )
        ) : items.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              title="暂无符合条件的借用申请"
              description="可以切换状态标签、调整关键词或重置筛选条件后重新查询。"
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
              <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/70 text-xs text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-medium sm:px-6">
                      借用编号
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      标本信息
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium">
                      申请人
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      申请数量
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      实际借出
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">
                      剩余未还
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
                  {items.map((item) => {
                    const meta = borrowingStatusMeta(item.status, item.status_label);
                    const actualQty = actualQuantityOf(item);
                    const isPendingReview = item.status === 'pending_review';
                    const isPendingLend = item.status === 'pending_lend';
                    const isReturnable =
                      item.status === 'borrowed' || item.status === 'partially_returned';
                    const isCancellable = isPendingReview || isPendingLend;

                    return (
                      <tr key={item.id} className="align-top transition-state hover:bg-surface-low/60">
                        <td className="px-4 py-3.5 sm:px-6">
                          <Link
                            to={`/borrowings/${item.id}`}
                            className="font-mono text-xs font-semibold text-primary underline-offset-4 hover:underline"
                          >
                            {item.borrowing_no}
                          </Link>
                          <p className="numeric-tabular mt-1 text-[11px] text-muted-foreground">
                            提交于 {formatDateTime(item.created_at)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              <Package className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              {item.specimen_name || '—'}
                            </span>
                            {item.specimen_code ? (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {item.specimen_code}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            <UserRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                            {item.applicant_name || '—'}
                          </span>
                        </td>
                        <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px] font-medium text-foreground">
                          {formatNumber(item.request_quantity)}
                        </td>
                        <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px] text-foreground">
                          {actualQty > 0 ? (
                            formatNumber(actualQty)
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="numeric-tabular px-4 py-3.5 text-right font-mono text-[13px] text-foreground">
                          {item.status === 'pending_review' || item.status === 'pending_lend' ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            formatNumber(item.remaining_quantity)
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={
                              item.is_overdue
                                ? 'numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs font-medium text-destructive'
                                : 'numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs text-foreground'
                            }
                          >
                            <CalendarClock
                              className={
                                item.is_overdue
                                  ? 'h-3.5 w-3.5 text-destructive'
                                  : 'h-3.5 w-3.5 text-muted-foreground'
                              }
                              aria-hidden="true"
                            />
                            {formatDate(item.expected_return_date)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={meta.variant} size="sm" dot>
                              {meta.label}
                            </Badge>
                            {item.is_overdue ? (
                              <Badge variant="danger" size="sm">
                                已逾期
                              </Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 sm:px-6">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Link
                              to={`/borrowings/${item.id}`}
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

                            {isPendingLend && canLend ? (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<Send className="h-3.5 w-3.5" />}
                                onClick={() => openModal('lend', item)}
                              >
                                办理借出
                              </Button>
                            ) : null}

                            {isReturnable && canReturn ? (
                              <Button
                                variant="primary"
                                size="sm"
                                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                                onClick={() => openModal('return', item)}
                              >
                                归还验收
                              </Button>
                            ) : null}

                            {isCancellable && canCancel ? (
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

      {/* Footnote without export action */}
      <div className="flex items-start gap-2 rounded-md border border-outline-variant bg-surface-low/60 px-4 py-3 text-[11px] leading-4 text-muted-foreground">
        <ClipboardList className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          借用状态、逾期判定与剩余可还数量均以后端返回值与库存流水为准；借出与归还操作将实时联动标本库存四计数。
        </span>
      </div>

      <BorrowingActionModal state={modalState} onClose={() => setModalState(null)} />
    </div>
  );
}

export default BorrowingsPage;
