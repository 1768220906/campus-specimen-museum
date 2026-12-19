import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BookOpen,
  Boxes,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Eye,
  FolderTree,
  Heart,
  Leaf,
  ListChecks,
  Newspaper,
  Plus,
  RefreshCw,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { adminApi, type DashboardOverview } from '../services/adminApi';
import { ApiError } from '../lib/http';
import { cn, formatNumber } from '../lib/utils';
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
  StateView,
} from '../components/ui/StateView';

type KpiTone = 'primary' | 'warning' | 'success' | 'danger';

const KPI_TONE: Record<
  KpiTone,
  { iconBox: string; value: string }
> = {
  primary: { iconBox: 'bg-primary/10 text-primary', value: 'text-foreground' },
  warning: { iconBox: 'bg-warning-container/70 text-warning', value: 'text-warning' },
  success: { iconBox: 'bg-success-container text-success', value: 'text-foreground' },
  danger: { iconBox: 'bg-destructive-container text-destructive', value: 'text-destructive' },
};

interface KpiCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  tone?: KpiTone;
  hint?: ReactNode;
  badge?: ReactNode;
}

function KpiCard({ label, value, icon: Icon, tone = 'primary', hint, badge }: KpiCardProps) {
  const style = KPI_TONE[tone];
  return (
    <Card className="flex flex-col gap-3 p-5 transition-state hover:border-outline">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium leading-5 text-muted-foreground">{label}</span>
        <span
          className={cn(
            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
            style.iconBox,
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div className="flex items-baseline gap-2">
        <p
          className={cn(
            'numeric-tabular text-[30px] font-semibold leading-9 tracking-tight',
            style.value,
          )}
        >
          {formatNumber(value)}
        </p>
        {badge}
      </div>
      {hint ? (
        <div className="numeric-tabular text-xs leading-[18px] text-muted-foreground">{hint}</div>
      ) : null}
    </Card>
  );
}

interface PendingRowProps {
  label: string;
  description: string;
  count: number;
  icon: LucideIcon;
  to: string;
  canAccess: boolean;
}

function PendingRow({ label, description, count, icon: Icon, to, canAccess }: PendingRowProps) {
  const hasPending = count > 0;
  return (
    <div className="flex items-center gap-3 rounded-md border border-outline-variant bg-surface-low/60 px-3 py-3 transition-state hover:bg-surface-low">
      <span
        className={cn(
          'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
          hasPending
            ? 'bg-warning-container/70 text-warning'
            : 'bg-success-container text-success',
        )}
        aria-hidden="true"
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-5 text-foreground">{label}</p>
        <p className="truncate text-xs leading-[18px] text-muted-foreground">{description}</p>
      </div>
      <span
        className={cn(
          'numeric-tabular font-mono text-lg font-semibold',
          hasPending ? 'text-warning' : 'text-muted-foreground',
        )}
      >
        {formatNumber(count)}
      </span>
      {canAccess ? (
        <Link
          to={to}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition-state hover:bg-primary/10"
        >
          前往处理
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ) : (
        <Badge variant="outline" size="sm">
          仅查看
        </Badge>
      )}
    </div>
  );
}

interface StatRowProps {
  label: string;
  value: number;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'primary';
}

function StatRow({ label, value, tone = 'default' }: StatRowProps) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'warning'
        ? 'text-warning'
        : tone === 'danger'
          ? 'text-destructive'
          : tone === 'primary'
            ? 'text-primary'
            : 'text-foreground';
  return (
    <div className="flex items-center justify-between gap-3 border-b border-outline-variant/60 py-2 last:border-b-0 last:pb-0">
      <span className="text-xs leading-[18px] text-muted-foreground">{label}</span>
      <span className={cn('numeric-tabular font-mono text-[13px] font-medium', toneClass)}>
        {formatNumber(value)}
      </span>
    </div>
  );
}

interface DomainStatCardProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  badgeVariant: BadgeVariant;
  badgeText: string;
  children: ReactNode;
}

function DomainStatCard({
  title,
  subtitle,
  icon: Icon,
  badgeVariant,
  badgeText,
  children,
}: DomainStatCardProps) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold leading-5 text-foreground">{title}</h3>
            <p className="text-[11px] leading-4 text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <Badge variant={badgeVariant} size="sm">
          {badgeText}
        </Badge>
      </div>
      <div className="mt-4 flex flex-col">{children}</div>
    </Card>
  );
}

function InventorySummary({ overview }: { overview: DashboardOverview }) {
  const { total_quantity, available_quantity, borrowed_quantity, abnormal_pending_quantity } =
    overview.inventory;
  const denominator = Math.max(total_quantity, 1);
  const computedTotal = available_quantity + borrowed_quantity + abnormal_pending_quantity;
  const invariantOk = computedTotal === total_quantity;

  const counters = [
    {
      label: '馆藏总数',
      value: total_quantity,
      barClass: 'bg-primary',
      valueClass: 'text-foreground',
    },
    {
      label: '可借库存',
      value: available_quantity,
      barClass: 'bg-success',
      valueClass: 'text-success',
    },
    {
      label: '当前借出',
      value: borrowed_quantity,
      barClass: 'bg-secondary-container',
      valueClass: 'text-secondary',
    },
    {
      label: '异常待处理',
      value: abnormal_pending_quantity,
      barClass: 'bg-destructive',
      valueClass: abnormal_pending_quantity > 0 ? 'text-destructive' : 'text-muted-foreground',
    },
  ];

  return (
    <Card className="flex flex-col xl:col-span-7">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="flex items-center gap-2">
            <Boxes className="h-4 w-4 text-primary" aria-hidden="true" />
            馆藏库存四计数
          </CardTitle>
          <CardDescription>
            实时汇总在册标本库存状态；四项计数恒等：总数 = 可借 + 借出 + 异常待处理
          </CardDescription>
        </div>
        <Badge variant={invariantOk ? 'success' : 'danger'} size="sm" dot>
          {invariantOk ? '恒等式正常' : '计数待核对'}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-5 pt-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {counters.map((counter) => (
            <div
              key={counter.label}
              className="flex flex-col gap-1.5 rounded-md border border-outline-variant bg-surface-low/70 p-3.5"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium leading-4 text-muted-foreground">
                <span
                  className={cn('h-2 w-2 rounded-full', counter.barClass)}
                  aria-hidden="true"
                />
                {counter.label}
              </span>
              <span
                className={cn(
                  'numeric-tabular font-mono text-2xl font-semibold leading-8',
                  counter.valueClass,
                )}
              >
                {formatNumber(counter.value)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-container">
            <div
              className="h-full bg-success transition-all"
              style={{ width: `${Math.min(100, (available_quantity / denominator) * 100)}%` }}
              title={`可借库存 ${available_quantity}`}
            />
            <div
              className="h-full bg-secondary-container transition-all"
              style={{ width: `${Math.min(100, (borrowed_quantity / denominator) * 100)}%` }}
              title={`当前借出 ${borrowed_quantity}`}
            />
            <div
              className="h-full bg-destructive transition-all"
              style={{ width: `${Math.min(100, (abnormal_pending_quantity / denominator) * 100)}%` }}
              title={`异常待处理 ${abnormal_pending_quantity}`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] leading-4 text-muted-foreground">
            <span>在册标本 {formatNumber(overview.specimen_total)} 件</span>
            <span className="numeric-tabular">
              已发布 {formatNumber(overview.specimen_published)} 件 · 未发布{' '}
              {formatNumber(overview.specimen_total - overview.specimen_published)} 件
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PendingSummary({ overview }: { overview: DashboardOverview }) {
  const { hasPermission } = useAuth();

  return (
    <Card className="flex flex-col xl:col-span-5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="h-4 w-4 text-primary" aria-hidden="true" />
          待审核与待处理事项
        </CardTitle>
        <CardDescription>集中查看需要管理员跟进的预约、借用、活动与库存异常</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3 pt-5">
        <div className="flex flex-col gap-2.5">
          <PendingRow
            label="参观预约待审核"
            description="待审核的参观预约申请"
            count={overview.pending_reservations}
            icon={CalendarClock}
            to="/reservations"
            canAccess={hasPermission('visit_reservation.view')}
          />
          <PendingRow
            label="借用申请待审核"
            description="待审核的标本借用申请"
            count={overview.pending_borrowings}
            icon={ClipboardList}
            to="/borrowings"
            canAccess={hasPermission('borrowing.view')}
          />
          <PendingRow
            label="活动报名待审核"
            description="待审核的科普活动报名"
            count={overview.pending_activity_registrations}
            icon={BookOpen}
            to="/content?tab=activities"
            canAccess={hasPermission('activity.view')}
          />
          <PendingRow
            label="库存异常待处理"
            description="待修复或待核销的库存异常"
            count={overview.pending_inventory_anomalies}
            icon={AlertTriangle}
            to="/inventory"
            canAccess={hasPermission('inventory.view')}
          />
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-md border border-outline-variant bg-surface-low/70 px-3 py-2.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            未读通知
            <span className="numeric-tabular font-mono font-semibold text-foreground">
              {formatNumber(overview.unread_notifications)}
            </span>
          </span>
          <span className="numeric-tabular">
            近 7 日新生成通知 {formatNumber(overview.recent_notifications)} 条
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const { hasPermission } = useAuth();
  const canViewStatistics = hasPermission('statistics.view');

  const overviewQuery = useQuery({
    queryKey: ['admin', 'dashboard', 'overview'],
    queryFn: () => adminApi.dashboard.getOverview(),
    staleTime: 30_000,
  });

  const statisticsQuery = useQuery({
    queryKey: ['admin', 'dashboard', 'statistics'],
    queryFn: () => adminApi.dashboard.getStatistics(),
    enabled: canViewStatistics,
    staleTime: 60_000,
  });

  const overview = overviewQuery.data;
  const statistics = statisticsQuery.data;

  const handleRefresh = () => {
    void overviewQuery.refetch();
    if (canViewStatistics) {
      void statisticsQuery.refetch();
    }
  };

  const refreshing = overviewQuery.isFetching || statisticsQuery.isFetching;

  return (
    <div className="flex flex-col gap-6">
      {/* Page heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Operations Overview · 运营概览
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            标本馆运营数据仪表盘
          </h2>
          <p className="numeric-tabular text-xs leading-[18px] text-muted-foreground">
            {statistics
              ? `数据统计周期：${statistics.date_from} 至 ${statistics.date_to} · 实时同步微信小程序端`
              : '实时同步微信小程序端馆藏、预约、借用与科普内容数据'}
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
            刷新数据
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

      {/* Overview states */}
      {overviewQuery.isPending ? (
        <LoadingState
          title="正在加载运营仪表盘…"
          description="正在汇总馆藏、库存、预约、借用与内容数据。"
        />
      ) : overviewQuery.isError ? (
        overviewQuery.error instanceof ApiError && overviewQuery.error.isForbidden ? (
          <ForbiddenState description="当前账号无权查看仪表盘数据，请联系超级管理员开通 dashboard.view 权限。" />
        ) : (
          <ErrorState
            description={
              overviewQuery.error instanceof ApiError
                ? overviewQuery.error.message
                : '运营数据加载失败，请稍后重试。'
            }
            onRetry={() => void overviewQuery.refetch()}
          />
        )
      ) : !overview ? (
        <EmptyState title="暂无运营数据" description="目前没有可展示的仪表盘概览数据。" />
      ) : (
        <>
          {/* 8 core KPI cards */}
          <section aria-label="核心运营指标" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="在馆标本总数"
              value={overview.specimen_total}
              icon={Leaf}
              tone="primary"
              hint={
                <>
                  已发布{' '}
                  <span className="font-medium text-success">
                    {formatNumber(overview.specimen_published)}
                  </span>{' '}
                  件 · 未发布{' '}
                  {formatNumber(overview.specimen_total - overview.specimen_published)} 件
                </>
              }
            />
            <KpiCard
              label="待审核参观预约"
              value={overview.pending_reservations}
              icon={CalendarClock}
              tone={overview.pending_reservations > 0 ? 'warning' : 'primary'}
              hint={
                <>
                  累计预约人数{' '}
                  <span className="font-medium text-foreground">
                    {formatNumber(overview.reservation_people_total)}
                  </span>{' '}
                  人 · 今日到馆 {formatNumber(overview.today_visits)} 人
                </>
              }
            />
            <KpiCard
              label="当前借出标本"
              value={overview.current_borrowed_quantity}
              icon={BookOpen}
              tone="primary"
              hint={
                <>
                  借用中 {formatNumber(overview.active_borrowings)} 单 · 逾期{' '}
                  <span
                    className={cn(
                      'font-medium',
                      overview.overdue_borrowings > 0 ? 'text-destructive' : 'text-muted-foreground',
                    )}
                  >
                    {formatNumber(overview.overdue_borrowings)} 单
                  </span>
                </>
              }
            />
            <KpiCard
              label="待审核借用申请"
              value={overview.pending_borrowings}
              icon={ClipboardList}
              tone={overview.pending_borrowings > 0 ? 'warning' : 'primary'}
              hint={
                <>
                  申请单 {formatNumber(overview.borrowing_application_count)} 单 · 实际借出{' '}
                  <span className="font-medium text-foreground">
                    {formatNumber(overview.actual_lent_quantity)}
                  </span>{' '}
                  件
                </>
              }
            />
            <KpiCard
              label="标本分类数量"
              value={overview.category_count}
              icon={FolderTree}
              tone="primary"
              hint="覆盖馆藏门类与分类编码管理"
            />
            <KpiCard
              label="待办审核总量"
              value={
                overview.pending_reservations +
                overview.pending_borrowings +
                overview.pending_activity_registrations +
                overview.pending_inventory_anomalies
              }
              icon={ListChecks}
              tone="warning"
              hint={
                <>
                  预约 {formatNumber(overview.pending_reservations)} · 借用{' '}
                  {formatNumber(overview.pending_borrowings)} · 活动{' '}
                  {formatNumber(overview.pending_activity_registrations)} · 异常{' '}
                  {formatNumber(overview.pending_inventory_anomalies)}
                </>
              }
            />
            <KpiCard
              label="科普文章总数"
              value={overview.article_count}
              icon={Newspaper}
              tone="primary"
              hint={
                statistics ? (
                  <>
                    累计浏览{' '}
                    <span className="font-medium text-foreground">
                      {formatNumber(statistics.engagement.article_view_count)}
                    </span>{' '}
                    · 收藏 {formatNumber(statistics.engagement.article_favorite_count)}
                  </>
                ) : (
                  '科普文章与文章分类管理'
                )
              }
            />
            <KpiCard
              label="科普活动总数"
              value={overview.activity_count}
              icon={CalendarDays}
              tone="primary"
              hint={
                <>
                  注册用户{' '}
                  <span className="font-medium text-foreground">
                    {formatNumber(overview.registered_user_count)}
                  </span>{' '}
                  人 · 待审核报名 {formatNumber(overview.pending_activity_registrations)}
                </>
              }
            />
          </section>

          {/* Inventory summary + pending reviews summary */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <InventorySummary overview={overview} />
            <PendingSummary overview={overview} />
          </section>
        </>
      )}

      {/* Recent statistics (A-STAT-02) */}
      <section aria-label="近期运营统计" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold leading-[26px] text-foreground">近期分维度统计</h3>
            <p className="text-xs leading-[18px] text-muted-foreground">
              预约、借用、活动报名与内容互动数据汇总
              {statistics ? `（${statistics.date_from} 至 ${statistics.date_to}）` : ''}
            </p>
          </div>
          {statistics ? (
            <Badge variant="primary" size="sm" dot>
              统计周期内累计
            </Badge>
          ) : null}
        </div>

        {!canViewStatistics ? (
          <StateView
            kind="forbidden"
            compact
            title="暂无分维度统计权限"
            description="当前账号未开通 statistics.view 权限，仅展示基础运营概览数据。"
          />
        ) : statisticsQuery.isPending ? (
          <StateView kind="loading" compact title="正在加载分维度统计…" description="正在汇总统计周期内的业务数据。" />
        ) : statisticsQuery.isError ? (
          <StateView
            kind="error"
            compact
            title="分维度统计加载失败"
            description={
              statisticsQuery.error instanceof ApiError
                ? statisticsQuery.error.message
                : '无法获取近期运营统计，请稍后重试。'
            }
            onRetry={() => void statisticsQuery.refetch()}
          />
        ) : !statistics ? (
          <StateView kind="empty" compact />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <DomainStatCard
              title="参观预约"
              subtitle="预约单数与到馆情况"
              icon={CalendarClock}
              badgeVariant="primary"
              badgeText={`${formatNumber(statistics.reservations.total_count)} 单`}
            >
              <StatRow label="预约总数" value={statistics.reservations.total_count} tone="primary" />
              <StatRow
                label="审核通过"
                value={statistics.reservations.approved_count}
                tone="success"
              />
              <StatRow
                label="已完成到馆"
                value={statistics.reservations.visited_count}
                tone="success"
              />
              <StatRow
                label="已取消 / 拒绝"
                value={statistics.reservations.cancelled_count}
                tone="warning"
              />
              <StatRow label="预约总人数" value={statistics.reservations.total_party_size} />
              <StatRow
                label="实际到馆人数"
                value={statistics.reservations.total_actual_visitors}
                tone="primary"
              />
            </DomainStatCard>

            <DomainStatCard
              title="标本借用"
              subtitle="申请、借出与归还"
              icon={ClipboardList}
              badgeVariant="secondary"
              badgeText={`${formatNumber(statistics.borrowings.application_count)} 单`}
            >
              <StatRow
                label="申请单数"
                value={statistics.borrowings.application_count}
                tone="primary"
              />
              <StatRow
                label="申请数量"
                value={statistics.borrowings.application_quantity}
              />
              <StatRow
                label="实际借出数量"
                value={statistics.borrowings.actual_lent_quantity}
                tone="success"
              />
              <StatRow label="已归还单数" value={statistics.borrowings.returned_count} tone="success" />
              <StatRow
                label="逾期单数"
                value={statistics.borrowings.overdue_count}
                tone={statistics.borrowings.overdue_count > 0 ? 'danger' : 'default'}
              />
            </DomainStatCard>

            <DomainStatCard
              title="活动报名"
              subtitle="报名审核与到场"
              icon={Users}
              badgeVariant="primary"
              badgeText={`${formatNumber(statistics.activities.registration_count)} 人`}
            >
              <StatRow
                label="报名总数"
                value={statistics.activities.registration_count}
                tone="primary"
              />
              <StatRow
                label="审核通过"
                value={statistics.activities.approved_count}
                tone="success"
              />
              <StatRow
                label="实际参加"
                value={statistics.activities.attended_count}
                tone="success"
              />
              <StatRow
                label="爽约"
                value={statistics.activities.no_show_count}
                tone={statistics.activities.no_show_count > 0 ? 'warning' : 'default'}
              />
            </DomainStatCard>

            <DomainStatCard
              title="内容互动"
              subtitle="标本与文章浏览收藏"
              icon={Eye}
              badgeVariant="success"
              badgeText="小程序端"
            >
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/60 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  标本累计浏览
                </span>
                <span className="numeric-tabular font-mono text-[13px] font-medium text-foreground">
                  {formatNumber(statistics.engagement.specimen_view_count)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/60 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Heart className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  标本收藏
                </span>
                <span className="numeric-tabular font-mono text-[13px] font-medium text-foreground">
                  {formatNumber(statistics.engagement.specimen_favorite_count)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-outline-variant/60 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  文章累计浏览
                </span>
                <span className="numeric-tabular font-mono text-[13px] font-medium text-foreground">
                  {formatNumber(statistics.engagement.article_view_count)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Heart className="h-3.5 w-3.5 text-secondary" aria-hidden="true" />
                  文章收藏
                </span>
                <span className="numeric-tabular font-mono text-[13px] font-medium text-foreground">
                  {formatNumber(statistics.engagement.article_favorite_count)}
                </span>
              </div>
            </DomainStatCard>
          </div>
        )}
      </section>

      {/* Archival footnote */}
      {overview ? (
        <div className="flex items-center gap-2 rounded-md border border-outline-variant bg-surface-low/60 px-4 py-3 text-[11px] leading-4 text-muted-foreground">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
          <span>
            数据口径以后端聚合接口为准，页面仅展示服务端返回值，不在浏览器端重新计算库存、名额或借用统计规则。
          </span>
        </div>
      ) : null}
    </div>
  );
}

export default DashboardPage;
