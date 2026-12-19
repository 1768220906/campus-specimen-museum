import type { ReactNode } from 'react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  Package,
  Paperclip,
  Phone,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/ui/Toast';
import {
  adminApi,
  type BorrowingStatus,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage } from '../lib/http';
import { formatDate, formatDateTime, formatNumber } from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import {
  BorrowingActionModal,
  borrowingStatusMeta,
  formatBytes,
  type BorrowingAction,
  type BorrowingModalState,
} from './BorrowingsPage';

/* ==================================================================
 * Detail response shape (supports nested Laravel payload + flat aliases)
 * ================================================================== */

interface BorrowingReturnView {
  id?: number;
  returned_at?: string | null;
  good_quantity?: number;
  damaged_quantity?: number;
  lost_quantity?: number;
  anomaly_note?: string | null;
  acceptor_name?: string | null;
}

interface BorrowingLendView {
  id?: number;
  actual_quantity?: number;
  lent_at?: string | null;
  handler_name?: string | null;
  operator_name?: string | null;
  remark?: string | null;
}

interface BorrowingAttachmentView {
  id: number;
  original_name?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  uploaded_at?: string | null;
  created_at?: string | null;
  download_url?: string | null;
}

interface BorrowingAnomalyView {
  id?: number;
  anomaly_no?: string;
  anomaly_type?: string;
  status?: string;
  quantity?: number;
  reason?: string | null;
}

interface BorrowingReviewView {
  reviewer_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
}

interface BorrowingCancellationView {
  cancelled_by_type?: string | null;
  cancelled_by_admin_name?: string | null;
  cancelled_by_name?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
}

interface BorrowingDetailView {
  id: number;
  borrowing_no: string;
  status: BorrowingStatus;
  status_label?: string;
  is_overdue: boolean;
  request_quantity: number;
  actual_quantity: number;
  returned_quantity?: number;
  remaining_quantity: number;
  specimen: {
    id?: number;
    name?: string;
    specimen_code?: string;
  } | null;
  applicant?: Record<string, unknown> | null;
  user?: Record<string, unknown> | null;
  applicant_name?: string;
  purpose?: string | null;
  purpose_type?: string | null;
  purpose_detail?: string | null;
  planned_borrow_date?: string | null;
  expected_return_date?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  review?: BorrowingReviewView | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  cancellation?: BorrowingCancellationView | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  lend?: BorrowingLendView | null;
  lends?: BorrowingLendView[];
  returns?: BorrowingReturnView[];
  attachments?: BorrowingAttachmentView[];
  anomalies?: BorrowingAnomalyView[];
  inventory_logs?: Array<Record<string, unknown>>;
  created_at?: string;
  updated_at?: string;
}

const IDENTITY_TYPE_LABELS: Record<string, string> = {
  student: '在校学生',
  teacher: '教职工',
  other_campus: '其他校园用户',
};

const PURPOSE_TYPE_LABELS: Record<string, string> = {
  teaching: '教学使用',
  research: '科研使用',
  campus_display: '校园展示',
  other: '其他用途',
};

const ANOMALY_TYPE_LABELS: Record<string, string> = {
  damaged: '损坏',
  lost: '丢失',
};

const ANOMALY_STATUS_LABELS: Record<string, string> = {
  pending_repair: '待修复',
  repaired: '已修复',
  scrapped: '已报废',
  registered: '已登记',
};

const ANOMALY_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  pending_repair: 'warning',
  repaired: 'success',
  scrapped: 'neutral',
  registered: 'primary',
};

function asText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  return getApiErrorMessage(error, fallback);
}

function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] leading-4 text-muted-foreground">{label}</span>
      <span className="break-words text-sm leading-5 text-foreground">{children}</span>
    </div>
  );
}

function SubHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof FileText;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <h4 className="text-sm font-semibold leading-5 text-foreground">{title}</h4>
        {description ? (
          <p className="mt-0.5 text-xs leading-[18px] text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-outline-variant bg-surface-low/50 px-4 py-5 text-center text-xs leading-5 text-muted-foreground">
      {children}
    </div>
  );
}

export function BorrowingDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission } = useAuth();
  const toast = useToast();

  const canView = hasPermission('borrowing.view');
  const canReview = hasPermission('borrowing.review');
  const canCancel = hasPermission('borrowing.cancel');
  const canLend = hasPermission('borrowing.lend');
  const canReturn = hasPermission('borrowing.return');
  const canViewUser = hasPermission('user.view');

  const borrowingId = Number(params.id ?? '');
  const validId = Number.isInteger(borrowingId) && borrowingId > 0;

  const [modalState, setModalState] = useState<BorrowingModalState | null>(null);
  const [previewingId, setPreviewingId] = useState<number | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admin', 'borrowings', 'detail', borrowingId],
    queryFn: () => adminApi.borrowings.get(borrowingId),
    enabled: canView && validId,
  });

  const previewMutation = useMutation({
    mutationFn: (attachment: BorrowingAttachmentView) =>
      adminApi.borrowings.getAttachment(borrowingId, attachment.id),
    onSuccess: (result, attachment) => {
      if (!result.download_url) {
        toast.error('未获取到临时下载链接', '后端未返回有效的附件临时签名地址，请稍后重试。');
        return;
      }
      // A-BRW-03 returns a short-lived (10 minute) signed URL; open it in a new tab only.
      window.open(result.download_url, '_blank', 'noopener,noreferrer');
      const minutes = Math.max(1, Math.round((result.expires_in || 600) / 60));
      toast.success(
        '已获取私有附件临时链接',
        `${attachment.original_name || '附件'} 已在新标签页打开，链接有效期约 ${minutes} 分钟。`,
      );
    },
    onError: (error) => {
      toast.error(
        '附件临时链接获取失败',
        errorMessage(error, '无法获取私有证明附件的临时签名链接，请稍后重试。'),
      );
    },
    onSettled: () => {
      setPreviewingId(null);
    },
  });

  const detail = detailQuery.data as unknown as BorrowingDetailView | undefined;

  const openModal = (action: BorrowingAction) => {
    if (!detail) return;
    setModalState({
      action,
      target: {
        id: detail.id,
        borrowing_no: detail.borrowing_no,
        request_quantity: detail.request_quantity,
        actual_quantity: detail.actual_quantity,
        remaining_quantity: detail.remaining_quantity,
        status: detail.status,
        specimen_name: detail.specimen?.name,
        applicant_name: detail.applicant_name,
      },
    });
  };

  const handlePreviewAttachment = (attachment: BorrowingAttachmentView) => {
    if (previewMutation.isPending) return;
    setPreviewingId(attachment.id);
    previewMutation.mutate(attachment);
  };

  if (!canView) {
    return (
      <ForbiddenState description="当前账号无权查看标本借用详情，请联系超级管理员开通 borrowing.view 权限。" />
    );
  }

  if (!validId) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <ErrorState
          title="借用编号无效"
          description="当前地址中的借用申请编号不合法，无法加载借用详情。"
          action={<BackLink />}
        />
      </div>
    );
  }

  if (detailQuery.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <LoadingState
          title="正在加载借用详情…"
          description="正在获取借用申请档案、借出归还记录与私有证明附件。"
        />
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        {detailQuery.error instanceof ApiError && detailQuery.error.isForbidden ? (
          <ForbiddenState description="当前账号无权查看该标本借用详情。" />
        ) : (
          <ErrorState
            description={
              detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : '借用详情加载失败，请稍后重试。'
            }
            onRetry={() => void detailQuery.refetch()}
          />
        )}
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <EmptyState title="借用申请不存在" description="该借用申请可能已不存在或已不可访问。" />
      </div>
    );
  }

  const meta = borrowingStatusMeta(detail.status, detail.status_label);
  const returns = detail.returns ?? [];
  const anomalies = detail.anomalies ?? [];
  const attachments = detail.attachments ?? [];
  const inventoryLogs = detail.inventory_logs ?? [];

  const lendRecords: BorrowingLendView[] =
    detail.lends && detail.lends.length > 0
      ? detail.lends
      : detail.lend
        ? [detail.lend]
        : [];

  const returnedQuantity =
    detail.returned_quantity ??
    returns.reduce(
      (sum, item) =>
        sum + (item.good_quantity ?? 0) + (item.damaged_quantity ?? 0) + (item.lost_quantity ?? 0),
      0,
    );
  const actualQuantity = detail.actual_quantity ?? 0;
  const remainingQuantity = detail.remaining_quantity ?? Math.max(0, actualQuantity - returnedQuantity);

  const applicant = (detail.applicant ?? detail.user ?? null) as Record<string, unknown> | null;
  const applicantName =
    detail.applicant_name ||
    asText(applicant?.real_name) ||
    asText(applicant?.nickname) ||
    detail.contact_name ||
    '—';
  const applicantPhone = asText(applicant?.phone) || detail.contact_phone || '—';
  const identityType = asText(applicant?.identity_type);
  const identityLabel = IDENTITY_TYPE_LABELS[identityType] ?? identityType;
  const studentStaffNo = asText(applicant?.student_staff_no);
  const college = asText(applicant?.college);
  const applicantIdValue = applicant?.id;
  const applicantId =
    typeof applicantIdValue === 'number' && Number.isFinite(applicantIdValue)
      ? applicantIdValue
      : undefined;

  const review = detail.review;
  const reviewerName = review?.reviewer_name ?? detail.reviewed_by_name ?? null;
  const reviewedAt = review?.reviewed_at ?? detail.reviewed_at ?? null;
  const reviewNote = review?.review_note ?? detail.review_note ?? null;

  const cancellation = detail.cancellation;
  const cancelledAt = cancellation?.cancelled_at ?? detail.cancelled_at ?? null;
  const cancelReason = cancellation?.cancel_reason ?? detail.cancel_reason ?? null;
  const cancelType = cancellation?.cancelled_by_type ?? null;
  const cancelledBy =
    cancelType === 'admin'
      ? cancellation?.cancelled_by_admin_name ||
        cancellation?.cancelled_by_name ||
        '后台管理员'
      : cancelType === 'user'
        ? '申请人自行撤回'
        : cancellation?.cancelled_by_admin_name || cancellation?.cancelled_by_name || null;

  const purposeType = detail.purpose_type ?? '';
  const purposeLabel =
    PURPOSE_TYPE_LABELS[purposeType] || detail.purpose || purposeType || '未填写';
  const purposeDetail = detail.purpose_detail || (detail.purpose && detail.purpose !== purposeLabel ? detail.purpose : null);

  const isPendingReview = detail.status === 'pending_review';
  const isPendingLend = detail.status === 'pending_lend';
  const isReturnable =
    detail.status === 'borrowed' || detail.status === 'partially_returned';
  const isCancellable = isPendingReview || isPendingLend;

  return (
    <div className="flex flex-col gap-6">
      {/* Heading & contextual actions */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-2">
          <BackLink />
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display font-mono text-[26px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[30px]">
              {detail.borrowing_no}
            </h2>
            <Badge variant={meta.variant} dot>
              {meta.label}
            </Badge>
            {detail.is_overdue ? (
              <Badge variant="danger" size="sm">
                已逾期
              </Badge>
            ) : null}
          </div>
          <p className="text-xs leading-[18px] text-muted-foreground">
            标本 {detail.specimen?.name || '—'}
            {detail.specimen?.specimen_code ? `（${detail.specimen.specimen_code}）` : ''} · 申请人{' '}
            {applicantName} · 预计归还 {formatDate(detail.expected_return_date)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            loading={detailQuery.isFetching}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void detailQuery.refetch()}
          >
            刷新详情
          </Button>

          {isPendingReview && canReview ? (
            <>
              <Button
                variant="primary"
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={() => openModal('approve')}
              >
                审核通过
              </Button>
              <Button
                variant="outline"
                leftIcon={<XCircle className="h-4 w-4" />}
                onClick={() => openModal('reject')}
              >
                审核拒绝
              </Button>
            </>
          ) : null}

          {isPendingLend && canLend ? (
            <Button
              variant="primary"
              leftIcon={<Send className="h-4 w-4" />}
              onClick={() => openModal('lend')}
            >
              办理借出
            </Button>
          ) : null}

          {isReturnable && canReturn ? (
            <Button
              variant="primary"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => openModal('return')}
            >
              归还验收
            </Button>
          ) : null}

          {isCancellable && canCancel ? (
            <Button
              variant="outline"
              leftIcon={<Ban className="h-4 w-4" />}
              onClick={() => openModal('cancel')}
            >
              取消申请
            </Button>
          ) : null}
        </div>
      </section>

      {/* Profile + specimen + applicant */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="flex flex-col xl:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              借用申请完整档案
            </CardTitle>
            <CardDescription>申请数量、借出归还进度、用途与经办联系信息</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 pt-5">
            {/* Quantity counters */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: '申请数量', value: detail.request_quantity, tone: 'text-foreground' },
                { label: '实际借出', value: actualQuantity, tone: 'text-primary' },
                { label: '已归还', value: returnedQuantity, tone: 'text-success' },
                {
                  label: '剩余未还',
                  value: remainingQuantity,
                  tone: remainingQuantity > 0 ? 'text-warning' : 'text-success',
                },
              ].map((counter) => (
                <div
                  key={counter.label}
                  className="flex flex-col gap-1 rounded-md border border-outline-variant bg-surface-low/70 p-3"
                >
                  <span className="text-[11px] font-medium leading-4 text-muted-foreground">
                    {counter.label}
                  </span>
                  <span
                    className={`numeric-tabular font-mono text-2xl font-semibold leading-8 ${counter.tone}`}
                  >
                    {formatNumber(counter.value)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <DetailItem label="借用编号">
                <span className="font-mono text-xs font-semibold">{detail.borrowing_no}</span>
              </DetailItem>
              <DetailItem label="当前状态">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={meta.variant} size="sm" dot>
                    {meta.label}
                  </Badge>
                  {detail.is_overdue ? (
                    <Badge variant="danger" size="sm">
                      逾期未还
                    </Badge>
                  ) : null}
                </div>
              </DetailItem>
              <DetailItem label="借用用途">
                <span className="font-medium">{purposeLabel}</span>
                {purposeDetail ? (
                  <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-muted-foreground">
                    {purposeDetail}
                  </p>
                ) : null}
              </DetailItem>
              <DetailItem label="计划借用日期">{formatDate(detail.planned_borrow_date)}</DetailItem>
              <DetailItem label="预计归还日期">
                <span
                  className={
                    detail.is_overdue
                      ? 'numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs font-medium text-destructive'
                      : 'numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs'
                  }
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDate(detail.expected_return_date)}
                </span>
              </DetailItem>
              <DetailItem label="提交时间">{formatDateTime(detail.created_at)}</DetailItem>
              <DetailItem label="借用填报联系人">{detail.contact_name || '—'}</DetailItem>
              <DetailItem label="借用填报电话">
                <span className="numeric-tabular inline-flex items-center gap-1.5 font-mono text-xs">
                  <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  {detail.contact_phone || '—'}
                </span>
              </DetailItem>
              <DetailItem label="最近更新">{formatDateTime(detail.updated_at)}</DetailItem>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4 xl:col-span-5">
          {/* Specimen summary */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" aria-hidden="true" />
                标本摘要
              </CardTitle>
              <CardDescription>本次借用申请对应的馆藏标本档案</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-x-6 gap-y-4 pt-5 sm:grid-cols-2">
              <DetailItem label="标本名称">
                <span className="font-medium">{detail.specimen?.name || '—'}</span>
              </DetailItem>
              <DetailItem label="标本编号 / 编码">
                <span className="font-mono text-xs">{detail.specimen?.specimen_code || '—'}</span>
              </DetailItem>
              <DetailItem label="标本档案 ID">
                {detail.specimen?.id ? (
                  <span className="font-mono text-xs">#{detail.specimen.id}</span>
                ) : (
                  '—'
                )}
              </DetailItem>
              <DetailItem label="借出库存状态">
                {actualQuantity > 0 ? (
                  <Badge variant={remainingQuantity > 0 ? 'warning' : 'success'} size="sm" dot>
                    {remainingQuantity > 0 ? '借出未还清' : '已全部归还'}
                  </Badge>
                ) : (
                  <Badge variant="neutral" size="sm" dot>
                    尚未借出
                  </Badge>
                )}
              </DetailItem>
            </CardContent>
          </Card>

          {/* Applicant info */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
                申请人信息
              </CardTitle>
              <CardDescription>小程序用户身份资料与申请联系人</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-x-6 gap-y-4 pt-5 sm:grid-cols-2">
              <DetailItem label="申请人">
                <span className="font-medium">{applicantName}</span>
              </DetailItem>
              <DetailItem label="身份类型">{identityLabel || '—'}</DetailItem>
              <DetailItem label="联系电话">
                <span className="numeric-tabular font-mono text-xs">{applicantPhone}</span>
              </DetailItem>
              <DetailItem label="学号 / 工号">
                {studentStaffNo ? (
                  <span className="font-mono text-xs">{studentStaffNo}</span>
                ) : (
                  '—'
                )}
              </DetailItem>
              <DetailItem label="学院 / 单位">{college || '—'}</DetailItem>
              <DetailItem label="小程序用户 ID">
                {applicantId && canViewUser ? (
                  <Link
                    to={`/users/${applicantId}`}
                    className="inline-flex items-center gap-1 font-mono text-xs font-medium text-primary underline-offset-4 hover:underline"
                  >
                    #{applicantId}
                  </Link>
                ) : applicantId ? (
                  <span className="font-mono text-xs">#{applicantId}</span>
                ) : (
                  '—'
                )}
              </DetailItem>
              <DetailItem label="申请填报联系人">{detail.contact_name || '—'}</DetailItem>
              <DetailItem label="申请填报电话">
                <span className="numeric-tabular font-mono text-xs">
                  {detail.contact_phone || '—'}
                </span>
              </DetailItem>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Review / cancellation + lend record */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              审核与取消记录
            </CardTitle>
            <CardDescription>借用申请审核意见与后台/用户取消留痕</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 pt-5">
            <section className="flex flex-col gap-3">
              <SubHeading icon={ShieldCheck} title="审核记录" />
              {reviewedAt || reviewerName || reviewNote ? (
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-md border border-outline-variant bg-surface-low/60 p-4 sm:grid-cols-2">
                  <DetailItem label="审核结果">
                    <Badge
                      variant={
                        detail.status === 'rejected'
                          ? 'danger'
                          : reviewedAt
                            ? 'success'
                            : 'neutral'
                      }
                      size="sm"
                      dot
                    >
                      {detail.status === 'rejected'
                        ? '已拒绝'
                        : reviewedAt
                          ? '已通过'
                          : '待审核'}
                    </Badge>
                  </DetailItem>
                  <DetailItem label="审核人">{reviewerName || '—'}</DetailItem>
                  <DetailItem label="审核时间">{formatDateTime(reviewedAt)}</DetailItem>
                  <div className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[11px] leading-4 text-muted-foreground">审核意见</span>
                    <p className="whitespace-pre-wrap break-words text-sm leading-5 text-foreground">
                      {reviewNote?.trim() || '无'}
                    </p>
                  </div>
                </div>
              ) : (
                <EmptyHint>尚未完成审核，暂无审核记录。</EmptyHint>
              )}
            </section>

            <section className="flex flex-col gap-3 border-t border-outline-variant pt-5">
              <SubHeading icon={Ban} title="取消记录" />
              {cancelledAt || cancelReason ? (
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-md border border-outline-variant bg-surface-low/60 p-4 sm:grid-cols-2">
                  <DetailItem label="取消时间">{formatDateTime(cancelledAt)}</DetailItem>
                  <DetailItem label="取消发起方">{cancelledBy || '—'}</DetailItem>
                  <div className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[11px] leading-4 text-muted-foreground">取消原因</span>
                    <p className="whitespace-pre-wrap break-words text-sm leading-5 text-foreground">
                      {cancelReason?.trim() || '未填写取消原因'}
                    </p>
                  </div>
                </div>
              ) : (
                <EmptyHint>该申请未发生取消操作。</EmptyHint>
              )}
            </section>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="h-4 w-4 text-primary" aria-hidden="true" />
              实际借出记录
            </CardTitle>
            <CardDescription>A-BRW-07 登记的实际借出数量、经办人与库存联动</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            {lendRecords.length === 0 ? (
              <EmptyHint>尚未办理实际借出登记。</EmptyHint>
            ) : (
              <div className="flex flex-col gap-3">
                {lendRecords.map((lend, index) => (
                  <div
                    key={lend.id ?? index}
                    className="rounded-md border border-outline-variant bg-surface-low/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                        借出时间 {formatDateTime(lend.lent_at)}
                      </span>
                      <Badge variant="primary" size="sm">
                        实际借出 {formatNumber(lend.actual_quantity ?? 0)} 件
                      </Badge>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                      <DetailItem label="经办人">
                        {lend.handler_name || lend.operator_name || '—'}
                      </DetailItem>
                      <DetailItem label="借出数量">
                        <span className="numeric-tabular font-mono">
                          {formatNumber(lend.actual_quantity ?? 0)} 件
                        </span>
                      </DetailItem>
                      <div className="flex flex-col gap-0.5 sm:col-span-2">
                        <span className="text-[11px] leading-4 text-muted-foreground">借出备注</span>
                        <p className="whitespace-pre-wrap break-words text-sm leading-5 text-foreground">
                          {lend.remark?.trim() || '无'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Returns & anomalies */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-primary" aria-hidden="true" />
            归还验收记录与库存异常
          </CardTitle>
          <CardDescription>
            支持部分或全部归还，完好、损坏、丢失数量分别登记并自动生成异常记录
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6 pt-5">
          <section className="flex flex-col gap-3">
            <SubHeading
              icon={RotateCcw}
              title="归还记录"
              description={`累计已归还 ${formatNumber(returnedQuantity)} 件，剩余未还 ${formatNumber(remainingQuantity)} 件`}
            />
            {returns.length === 0 ? (
              <EmptyHint>暂无归还验收记录。</EmptyHint>
            ) : (
              <div className="flex flex-col gap-3">
                {returns.map((item, index) => {
                  const good = item.good_quantity ?? 0;
                  const damaged = item.damaged_quantity ?? 0;
                  const lost = item.lost_quantity ?? 0;
                  const hasAnomaly = damaged + lost > 0;
                  return (
                    <div
                      key={item.id ?? index}
                      className="rounded-md border border-outline-variant bg-surface-low/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
                          归还时间 {formatDateTime(item.returned_at)}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="success" size="sm">
                            完好 {formatNumber(good)}
                          </Badge>
                          {damaged > 0 ? (
                            <Badge variant="warning" size="sm">
                              损坏 {formatNumber(damaged)}
                            </Badge>
                          ) : null}
                          {lost > 0 ? (
                            <Badge variant="danger" size="sm">
                              丢失 {formatNumber(lost)}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                        <DetailItem label="完好归还数量">
                          <span className="numeric-tabular font-mono">{formatNumber(good)} 件</span>
                        </DetailItem>
                        <DetailItem label="损坏数量">
                          <span className="numeric-tabular font-mono">{formatNumber(damaged)} 件</span>
                        </DetailItem>
                        <DetailItem label="丢失数量">
                          <span className="numeric-tabular font-mono">{formatNumber(lost)} 件</span>
                        </DetailItem>
                        <DetailItem label="验收人">{item.acceptor_name || '—'}</DetailItem>
                        {hasAnomaly ? (
                          <div className="flex flex-col gap-0.5 sm:col-span-4">
                            <span className="text-[11px] leading-4 text-muted-foreground">
                              异常说明
                            </span>
                            <p className="whitespace-pre-wrap break-words text-sm leading-5 text-foreground">
                              {item.anomaly_note?.trim() || '未填写异常说明'}
                            </p>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3 border-t border-outline-variant pt-5">
            <SubHeading
              icon={AlertTriangle}
              title="异常记录"
              description="归还验收中产生的损坏与丢失异常，后续在库存异常处理中跟进"
            />
            {anomalies.length === 0 ? (
              <EmptyHint>暂无与本次借用关联的库存异常记录。</EmptyHint>
            ) : (
              <div className="overflow-x-auto rounded-md border border-outline-variant">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-low/70 text-muted-foreground">
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        异常编号
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        异常类型
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-right font-medium">
                        数量
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        处理状态
                      </th>
                      <th scope="col" className="px-3 py-2.5 font-medium">
                        异常原因
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/70">
                    {anomalies.map((anomaly, index) => {
                      const anomalyType = anomaly.anomaly_type || '';
                      const anomalyStatus = anomaly.status || '';
                      return (
                        <tr key={anomaly.id ?? anomaly.anomaly_no ?? index}>
                          <td className="px-3 py-2.5 font-mono font-medium text-foreground">
                            {anomaly.anomaly_no || '—'}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge
                              variant={anomalyType === 'lost' ? 'danger' : 'warning'}
                              size="sm"
                            >
                              {ANOMALY_TYPE_LABELS[anomalyType] || anomalyType || '—'}
                            </Badge>
                          </td>
                          <td className="numeric-tabular px-3 py-2.5 text-right font-mono font-medium text-foreground">
                            {formatNumber(anomaly.quantity ?? 0)}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge
                              variant={ANOMALY_STATUS_VARIANTS[anomalyStatus] || 'neutral'}
                              size="sm"
                            >
                              {ANOMALY_STATUS_LABELS[anomalyStatus] || anomalyStatus || '—'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-foreground">{anomaly.reason || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </CardContent>
      </Card>

      {/* Private proof attachments (A-BRW-03) */}
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              私有证明附件
            </CardTitle>
            <CardDescription>
              附件为申请人上传的私有证明材料，不暴露公开地址；点击“预览/下载”将调用 A-BRW-03
              获取有效期约 10 分钟的临时签名链接并在新标签页打开。
            </CardDescription>
          </div>
          <Badge variant="primary" size="sm" dot>
            私有安全存储
          </Badge>
        </CardHeader>
        <CardContent className="pt-5">
          {attachments.length === 0 ? (
            <EmptyHint>该借用申请未上传证明附件。</EmptyHint>
          ) : (
            <ul className="flex flex-col gap-3">
              {attachments.map((attachment) => {
                const isPreviewing = previewingId === attachment.id;
                const uploadedAt = attachment.uploaded_at ?? attachment.created_at;
                return (
                  <li
                    key={attachment.id}
                    className="flex flex-col justify-between gap-3 rounded-md border border-outline-variant bg-surface-low/60 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-card text-primary shadow-card"
                        aria-hidden="true"
                      >
                        <Paperclip className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium leading-5 text-foreground">
                          {attachment.original_name || '未命名附件'}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-4 text-muted-foreground">
                          <span className="font-mono">{attachment.mime_type || '未知类型'}</span>
                          <span className="numeric-tabular">{formatBytes(attachment.file_size_bytes)}</span>
                          <span className="numeric-tabular">
                            上传于 {formatDateTime(uploadedAt)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={isPreviewing}
                      disabled={previewMutation.isPending && !isPreviewing}
                      leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                      onClick={() => handlePreviewAttachment(attachment)}
                      title="获取 10 分钟有效的临时签名链接并在新标签页打开"
                    >
                      预览/下载
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Inventory logs (optional read-only context) */}
      {inventoryLogs.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Boxes className="h-4 w-4 text-primary" aria-hidden="true" />
              库存联动流水
            </CardTitle>
            <CardDescription>本次借用借出与归还操作同步写入的标本库存变动记录</CardDescription>
          </CardHeader>
          <CardContent className="pt-5">
            <div className="overflow-x-auto rounded-md border border-outline-variant">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-low/70 text-muted-foreground">
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      操作编号
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      余额类型
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      变动类型
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      数量变动
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      变动前
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      变动后
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/70">
                  {inventoryLogs.map((log, index) => {
                    const deltaValue =
                      typeof log.quantity_delta === 'number'
                        ? log.quantity_delta
                        : Number(asText(log.quantity_delta)) || 0;
                    const beforeValue =
                      typeof log.before_quantity === 'number'
                        ? log.before_quantity
                        : Number(asText(log.before_quantity));
                    const afterValue =
                      typeof log.after_quantity === 'number'
                        ? log.after_quantity
                        : Number(asText(log.after_quantity));
                    return (
                      <tr key={`${asText(log.operation_no)}-${index}`}>
                        <td className="px-3 py-2.5 font-mono font-medium text-foreground">
                          {asText(log.operation_no) || '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-muted-foreground">
                          {asText(log.balance_type) || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-foreground">
                          {asText(log.change_type) || '—'}
                        </td>
                        <td
                          className={
                            deltaValue < 0
                              ? 'numeric-tabular px-3 py-2.5 text-right font-mono font-medium text-destructive'
                              : 'numeric-tabular px-3 py-2.5 text-right font-mono font-medium text-success'
                          }
                        >
                          {deltaValue > 0 ? `+${deltaValue}` : deltaValue}
                        </td>
                        <td className="numeric-tabular px-3 py-2.5 text-right font-mono text-foreground">
                          {Number.isFinite(beforeValue) && asText(log.before_quantity) !== ''
                            ? formatNumber(beforeValue)
                            : '—'}
                        </td>
                        <td className="numeric-tabular px-3 py-2.5 text-right font-mono text-foreground">
                          {Number.isFinite(afterValue) && asText(log.after_quantity) !== ''
                            ? formatNumber(afterValue)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <BorrowingActionModal state={modalState} onClose={() => setModalState(null)} />
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/borrowings"
      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 transition-state hover:underline"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      返回标本借用列表
    </Link>
  );
}

export default BorrowingDetailPage;
