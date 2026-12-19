import type { ReactNode } from 'react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type VisitReservationItem,
  type VisitReservationStatus,
} from '../services/adminApi';
import { ApiError } from '../lib/http';
import { cn, formatDate, formatDateTime, formatNumber } from '../lib/utils';
import { Badge } from '../components/ui/Badge';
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
  ReservationActionModal,
  formatSlotTime,
  reservationStatusMeta,
  type ReservationAction,
  type ReservationModalState,
} from './ReservationsPage';

interface ReservationCancellation {
  cancelled_by_type?: string | null;
  cancelled_by_name?: string | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
}

interface ReservationDetailView extends VisitReservationItem {
  user_id?: number;
  cancellation?: ReservationCancellation | null;
  cancelled_by_type?: string | null;
  cancelled_by_name?: string | null;
  checked_in_by_name?: string | null;
  checked_in_at?: string | null;
  checkin_note?: string | null;
  updated_at?: string | null;
  user?: Record<string, unknown> | null;
  applicant?: Record<string, unknown> | null;
}

const IDENTITY_TYPE_LABELS: Record<string, string> = {
  student: '在校学生',
  teacher: '教职工',
  other_campus: '其他校园用户',
};

function asText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] leading-4 text-muted-foreground">{label}</span>
      <span className="break-words text-sm leading-5 text-foreground">{children}</span>
    </div>
  );
}

interface TimelineEntry {
  key: string;
  label: string;
  at?: string | null;
  actor?: string | null;
  note?: string | null;
  icon: LucideIcon;
  tone: 'primary' | 'success' | 'danger' | 'warning' | 'neutral';
}

const TIMELINE_TONE: Record<TimelineEntry['tone'], string> = {
  primary: 'bg-primary/10 text-primary',
  success: 'bg-success-container text-success',
  danger: 'bg-destructive-container text-destructive',
  warning: 'bg-warning-container text-warning',
  neutral: 'bg-surface-container text-muted-foreground',
};

export function ReservationDetailPage() {
  const params = useParams<{ id: string }>();
  const { hasPermission } = useAuth();

  const canView = hasPermission('visit_reservation.view');
  const canReview = hasPermission('visit_reservation.review');
  const canCancel = hasPermission('visit_reservation.cancel');
  const canArrivalCheck = hasPermission('visit_reservation.arrival_check');
  const canViewUser = hasPermission('user.view');

  const reservationId = Number(params.id ?? '');
  const validId = Number.isInteger(reservationId) && reservationId > 0;

  const [modalState, setModalState] = useState<ReservationModalState | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admin', 'reservations', 'detail', reservationId],
    queryFn: () => adminApi.visitReservations.get(reservationId),
    enabled: canView && validId,
  });

  const detail = detailQuery.data as ReservationDetailView | undefined;

  const openModal = (action: ReservationAction) => {
    if (!detail) return;
    setModalState({
      action,
      target: {
        id: detail.id,
        reservation_no: detail.reservation_no,
        party_size: detail.party_size,
        visit_date: detail.visit_date,
        slot_name: detail.slot_name,
        status: detail.status as VisitReservationStatus,
      },
    });
  };

  if (!canView) {
    return (
      <ForbiddenState description="当前账号无权查看参观预约详情，请联系超级管理员开通 visit_reservation.view 权限。" />
    );
  }

  if (!validId) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <ErrorState
          title="预约编号无效"
          description="当前地址中的预约编号不合法，无法加载预约详情。"
          action={<BackLink />}
        />
      </div>
    );
  }

  if (detailQuery.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <LoadingState title="正在加载预约详情…" description="正在获取预约档案、时段快照与审核核验记录。" />
      </div>
    );
  }

  if (detailQuery.isError) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        {detailQuery.error instanceof ApiError && detailQuery.error.isForbidden ? (
          <ForbiddenState description="当前账号无权查看该参观预约详情。" />
        ) : (
          <ErrorState
            description={
              detailQuery.error instanceof ApiError
                ? detailQuery.error.message
                : '预约详情加载失败，请稍后重试。'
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
        <EmptyState title="预约不存在" description="该预约可能已不存在或已不可访问。" />
      </div>
    );
  }

  const meta = reservationStatusMeta(detail);
  const applicant = (detail.applicant ?? detail.user ?? null) as Record<string, unknown> | null;
  const applicantName =
    asText(applicant?.real_name) ||
    asText(applicant?.name) ||
    asText(applicant?.nickname) ||
    detail.contact_name ||
    '—';
  const applicantPhone = asText(applicant?.phone) || detail.contact_phone || '—';
  const identityType = asText(applicant?.identity_type);
  const identityLabel = IDENTITY_TYPE_LABELS[identityType] ?? identityType;
  const studentStaffNo = asText(applicant?.student_staff_no);
  const college = asText(applicant?.college);
  const applicantIdValue = detail.user_id ?? applicant?.id;
  const applicantId =
    typeof applicantIdValue === 'number' && Number.isFinite(applicantIdValue)
      ? applicantIdValue
      : undefined;

  const cancellation = detail.cancellation;
  const cancelledAt = cancellation?.cancelled_at ?? detail.cancelled_at;
  const cancelReason = cancellation?.cancel_reason ?? detail.cancel_reason;
  const cancelledByType = cancellation?.cancelled_by_type ?? detail.cancelled_by_type;
  const cancelledByName =
    (cancellation?.cancelled_by_type === 'admin' ? cancellation?.cancelled_by_name : null) ??
    detail.cancelled_by_name;
  const cancelActor =
    cancelledByType === 'admin'
      ? cancelledByName || '后台管理员'
      : cancelledByType === 'user'
        ? '预约用户'
        : cancelledByName || null;

  const isPendingReview = detail.status === 'pending_review';
  const isApproved = detail.status === 'approved';
  const isActive = isPendingReview || isApproved;
  const isRejected = detail.status === 'rejected';
  const isCompleted = detail.status === 'completed' || detail.arrival_result !== null;

  const timeline: TimelineEntry[] = [];
  if (detail.created_at) {
    timeline.push({
      key: 'submitted',
      label: '提交预约申请',
      at: formatDateTime(detail.created_at),
      actor: detail.contact_name ? `预约联系人：${detail.contact_name}` : null,
      note: detail.visit_note ? `参观备注：${detail.visit_note}` : null,
      icon: CalendarClock,
      tone: 'primary',
    });
  }
  if (detail.reviewed_at) {
    timeline.push({
      key: 'reviewed',
      label: isRejected ? '审核拒绝' : '审核通过',
      at: formatDateTime(detail.reviewed_at),
      actor: detail.reviewed_by_name ? `审核人：${detail.reviewed_by_name}` : null,
      note: detail.review_note ? `审核意见：${detail.review_note}` : null,
      icon: isRejected ? XCircle : CheckCircle2,
      tone: isRejected ? 'danger' : 'success',
    });
  }
  if (cancelledAt) {
    timeline.push({
      key: 'cancelled',
      label: '取消预约',
      at: formatDateTime(cancelledAt),
      actor: cancelActor ? `操作人：${cancelActor}` : null,
      note: cancelReason ? `取消原因：${cancelReason}` : null,
      icon: Ban,
      tone: 'neutral',
    });
  }
  if (detail.checked_in_at || detail.arrival_result) {
    const arrivalLabel =
      detail.arrival_result_label ||
      (detail.arrival_result === 'no_show'
        ? '未到馆（no_show）'
        : detail.arrival_result === 'attended'
          ? '已到馆（visited）'
          : '—');
    const countText =
      detail.actual_attendee_count !== null && detail.actual_attendee_count !== undefined
        ? `实际到馆 ${formatNumber(detail.actual_attendee_count)} 人`
        : null;
    timeline.push({
      key: 'arrival',
      label: '到馆核验登记',
      at: detail.checked_in_at ? formatDateTime(detail.checked_in_at) : null,
      actor: detail.checked_in_by_name ? `核验人：${detail.checked_in_by_name}` : null,
      note: [arrivalLabel, countText, detail.checkin_note ? `核验备注：${detail.checkin_note}` : null]
        .filter(Boolean)
        .join(' · '),
      icon: UserCheck,
      tone: detail.arrival_result === 'no_show' ? 'danger' : 'success',
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Heading & contextual actions */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-2">
          <BackLink />
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display font-mono text-[26px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[30px]">
              {detail.reservation_no}
            </h2>
            <Badge variant={meta.variant} dot>
              {meta.label}
            </Badge>
            {detail.arrival_result ? (
              <Badge variant={detail.arrival_result === 'no_show' ? 'danger' : 'success'} size="sm">
                {detail.arrival_result === 'no_show' ? '未到馆' : '已到馆'}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs leading-[18px] text-muted-foreground">
            参观日期 {formatDate(detail.visit_date)} · {detail.slot_name || '未记录时段'}（
            {formatSlotTime(detail)}） · 预约 {formatNumber(detail.party_size)} 人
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

          {isApproved && canArrivalCheck ? (
            <Button
              variant="primary"
              leftIcon={<UserCheck className="h-4 w-4" />}
              onClick={() => openModal('arrival')}
            >
              到馆登记
            </Button>
          ) : null}

          {isActive && canCancel ? (
            <Button
              variant="outline"
              leftIcon={<Ban className="h-4 w-4" />}
              onClick={() => openModal('cancel')}
            >
              取消预约
            </Button>
          ) : null}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Full reservation profile */}
        <Card className="flex flex-col xl:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
              预约完整档案
            </CardTitle>
            <CardDescription>参观预约基础信息、联系人与人数统计</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-x-6 gap-y-4 pt-5 sm:grid-cols-2">
            <DetailItem label="预约编号">
              <span className="font-mono text-xs font-semibold">{detail.reservation_no}</span>
            </DetailItem>
            <DetailItem label="当前状态">
              <Badge variant={meta.variant} size="sm" dot>
                {meta.label}
              </Badge>
            </DetailItem>
            <DetailItem label="参观日期">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {formatDate(detail.visit_date)}
              </span>
            </DetailItem>
            <DetailItem label="参观时段">
              {detail.slot_name || '—'}
              <span className="numeric-tabular ml-1.5 font-mono text-xs text-muted-foreground">
                {formatSlotTime(detail)}
              </span>
            </DetailItem>
            <DetailItem label="预约人数">
              <span className="numeric-tabular font-mono font-medium">
                {formatNumber(detail.party_size)} 人
              </span>
            </DetailItem>
            <DetailItem label="实际到馆人数">
              {detail.actual_attendee_count !== null &&
              detail.actual_attendee_count !== undefined ? (
                <span className="numeric-tabular font-mono font-medium">
                  {formatNumber(detail.actual_attendee_count)} 人
                </span>
              ) : (
                <span className="text-muted-foreground">未登记</span>
              )}
            </DetailItem>
            <DetailItem label="联系人">
              <span className="inline-flex items-center gap-1.5">
                <UserRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {detail.contact_name || '—'}
              </span>
            </DetailItem>
            <DetailItem label="联系电话">
              <span className="numeric-tabular inline-flex items-center gap-1.5 font-mono">
                <Phone className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                {detail.contact_phone || '—'}
              </span>
            </DetailItem>
            <div className="flex flex-col gap-0.5 sm:col-span-2">
              <span className="text-[11px] leading-4 text-muted-foreground">参观备注</span>
              <p className="whitespace-pre-wrap break-words rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2 text-sm leading-6 text-foreground">
                {detail.visit_note?.trim() || '无'}
              </p>
            </div>
            <DetailItem label="提交时间">{formatDateTime(detail.created_at)}</DetailItem>
            <DetailItem label="最近更新">{formatDateTime(detail.updated_at)}</DetailItem>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4 xl:col-span-5">
          {/* Applicant snapshot */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
                申请人快照
              </CardTitle>
              <CardDescription>预约人身份信息与预约时填写的联系资料</CardDescription>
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
              <DetailItem label="预约填报联系人">{detail.contact_name || '—'}</DetailItem>
              <DetailItem label="预约填报电话">
                <span className="numeric-tabular font-mono text-xs">
                  {detail.contact_phone || '—'}
                </span>
              </DetailItem>
            </CardContent>
          </Card>

          {/* Slot snapshot */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                参观时段快照
              </CardTitle>
              <CardDescription>预约提交时记录的时间段信息，不随后台时段调整而变更</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-x-6 gap-y-4 pt-5 sm:grid-cols-2">
              <DetailItem label="时段名称">{detail.slot_name || '—'}</DetailItem>
              <DetailItem label="时段起止">
                <span className="numeric-tabular font-mono text-xs">{formatSlotTime(detail)}</span>
              </DetailItem>
              <DetailItem label="参观日期">{formatDate(detail.visit_date)}</DetailItem>
              <DetailItem label="预约人数">
                <span className="numeric-tabular font-mono">{formatNumber(detail.party_size)} 人</span>
              </DetailItem>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Audit trail */}
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              审核、取消与到馆核验记录
            </CardTitle>
            <CardDescription>预约流转全过程操作留痕，关键操作同步写入系统审计日志</CardDescription>
          </div>
          {isCompleted ? (
            <Badge variant={detail.arrival_result === 'no_show' ? 'danger' : 'success'} size="sm" dot>
              {detail.arrival_result === 'no_show' ? '爽约未到馆' : '已完成到馆核验'}
            </Badge>
          ) : null}
        </CardHeader>
        <CardContent className="pt-5">
          {timeline.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无流转记录。</p>
          ) : (
            <ol className="flex flex-col">
              {timeline.map((entry, index) => {
                const Icon = entry.icon;
                const isLast = index === timeline.length - 1;
                return (
                  <li key={entry.key} className="relative flex gap-4 pb-5 last:pb-0">
                    {!isLast ? (
                      <span
                        className="absolute left-4 top-9 h-[calc(100%-8px)] w-px bg-outline-variant"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span
                      className={cn(
                        'relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                        TIMELINE_TONE[entry.tone],
                      )}
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1 rounded-md border border-outline-variant bg-surface-low/60 px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium leading-5 text-foreground">
                          {entry.label}
                        </p>
                        <span className="numeric-tabular font-mono text-[11px] text-muted-foreground">
                          {entry.at || '时间未记录'}
                        </span>
                      </div>
                      {entry.actor ? (
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{entry.actor}</p>
                      ) : null}
                      {entry.note ? (
                        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-foreground">
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <ReservationActionModal state={modalState} onClose={() => setModalState(null)} />
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/reservations"
      className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 transition-state hover:underline"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      返回参观预约列表
    </Link>
  );
}

export default ReservationDetailPage;
