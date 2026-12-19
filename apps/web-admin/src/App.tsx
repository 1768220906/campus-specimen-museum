import { useEffect, type ReactNode } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  AlertTriangle,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Sprout,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import { AppShell } from './components/layout/AppShell';
import { ChangePasswordModal } from './components/auth/ChangePasswordModal';
import { Button } from './components/ui/Button';
import { ForbiddenState } from './components/ui/StateView';
import { getDefaultRoute } from './config/navigation';
import { ApiError } from './lib/http';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { NotFoundPage } from './pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          if (
            error.kind === 'unauthorized' ||
            error.kind === 'forbidden' ||
            error.kind === 'not_found' ||
            error.kind === 'validation' ||
            error.kind === 'conflict' ||
            error.kind === 'cancelled'
          ) {
            return false;
          }
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

function FullScreenLoader({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-card">
          <Sprout className="h-6 w-6 animate-pulse" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="max-w-sm text-xs leading-[18px] text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

function DefaultRedirect() {
  const { hasPermission } = useAuth();
  return <Navigate to={getDefaultRoute(hasPermission)} replace />;
}

/**
 * Forces a non-dismissible password change modal before any authenticated page
 * or AppShell is rendered when `admin.must_change_password === true`.
 */
function ForceChangePasswordScreen() {
  const { admin } = useAuth();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-6">
      <div className="parchment-grid pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="relative z-10 flex flex-col items-center gap-3 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-card">
          <Sprout className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="font-display text-[28px] font-semibold leading-9 text-foreground">
          校园标本馆数字管理平台
        </h1>
        <p className="max-w-md text-sm leading-[22px] text-muted-foreground">
          {admin?.name ? `${admin.name}，` : ''}
          当前账号需先完成登录密码修改，才能进入管理后台。
        </p>
      </div>
      <ChangePasswordModal open onClose={() => undefined} dismissible={false} />
    </div>
  );
}

function ProtectedRoute() {
  const { status, isAuthenticated, mustChangePassword, restoreError, retryRestore, logout } =
    useAuth();
  const location = useLocation();

  if (status === 'restoring') {
    return (
      <FullScreenLoader
        label="正在验证管理员登录会话…"
        hint="请稍候，正在向管理后台核验当前身份与权限。"
      />
    );
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="surface-enter flex w-full max-w-md flex-col items-center gap-4 rounded-lg border border-outline-variant bg-card p-8 text-center shadow-card">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-warning-container text-warning">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h1 className="text-base font-semibold text-foreground">会话恢复失败</h1>
            <p className="text-xs leading-[18px] text-muted-foreground">
              {restoreError || '无法连接管理后台服务，请检查网络后重试。'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={retryRestore}
            >
              重试连接
            </Button>
            <Button
              variant="outline"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => void logout()}
            >
              返回登录
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const redirect = `${location.pathname}${location.search}`;
    const target =
      redirect && redirect !== '/' ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login';
    return <Navigate to={target} replace />;
  }

  if (mustChangePassword) {
    return <ForceChangePasswordScreen />;
  }

  return <Outlet />;
}

function RequirePermission({
  anyOf,
  children,
}: {
  anyOf: string[];
  children: ReactNode;
}) {
  const { hasAnyPermission } = useAuth();

  if (!hasAnyPermission(anyOf)) {
    return (
      <div className="py-4">
        <ForbiddenState
          description={`当前账号无权访问该模块，请联系超级管理员。所需权限：${anyOf.join(' 或 ')}`}
          action={
            <Link
              to="/"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-outline-variant bg-card px-4 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              返回可访问首页
            </Link>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  return null;
}

function PlaceholderRoute({
  permission,
  title,
  prototype,
  batch,
  description,
}: {
  permission: string[];
  title: string;
  prototype: string;
  batch: string;
  description: string;
}) {
  return (
    <RequirePermission anyOf={permission}>
      <PlaceholderPage
        title={title}
        prototype={prototype}
        batch={batch}
        description={description}
        permissions={permission}
      />
    </RequirePermission>
  );
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<DefaultRedirect />} />

            <Route
              path="dashboard"
              element={
                <RequirePermission anyOf={['dashboard.view']}>
                  <DashboardPage />
                </RequirePermission>
              }
            />

            {/* WA-2: 标本、分类、库存与预约 */}
            <Route
              path="specimens"
              element={
                <PlaceholderRoute
                  permission={['specimen.view']}
                  title="标本信息管理"
                  prototype="web_2"
                  batch="WA-2"
                  description="管理馆藏标本档案、展示状态、分类归属与高清图集。"
                />
              }
            />
            <Route
              path="specimens/new"
              element={
                <PlaceholderRoute
                  permission={['specimen.view']}
                  title="录入新标本档案"
                  prototype="web_11"
                  batch="WA-2"
                  description="录入标本基础信息、采集与馆藏档案、形态说明及初始入库数量。"
                />
              }
            />
            <Route
              path="specimens/:id/edit"
              element={
                <PlaceholderRoute
                  permission={['specimen.view']}
                  title="编辑标本档案"
                  prototype="web_11"
                  batch="WA-2"
                  description="编辑标本档案信息、图集排序与封面设置。"
                />
              }
            />
            <Route
              path="specimen-categories"
              element={
                <PlaceholderRoute
                  permission={['specimen_category.view']}
                  title="标本分类管理"
                  prototype="web_8"
                  batch="WA-2"
                  description="维护标本分类名称、编码、封面、描述、排序与启用状态。"
                />
              }
            />
            <Route
              path="inventory"
              element={
                <PlaceholderRoute
                  permission={['inventory.view']}
                  title="标本库存与变动流水"
                  prototype="web_9"
                  batch="WA-2"
                  description="查看库存四计数、变动流水，办理入库登记、盘点调整与异常处理。"
                />
              }
            />
            <Route
              path="reservations"
              element={
                <PlaceholderRoute
                  permission={['visit_reservation.view']}
                  title="参观预约管理"
                  prototype="web_3"
                  batch="WA-2"
                  description="审核参观预约、登记到馆情况并管理参观时段与闭馆日期。"
                />
              }
            />
            <Route
              path="reservations/:id"
              element={
                <PlaceholderRoute
                  permission={['visit_reservation.view']}
                  title="参观预约详情"
                  prototype="web_19"
                  batch="WA-2"
                  description="查看预约基础档案、审核与到馆记录，并按权限执行审核操作。"
                />
              }
            />

            {/* WA-3: 借用、科普内容与公告轮播 */}
            <Route
              path="borrowings"
              element={
                <PlaceholderRoute
                  permission={['borrowing.view']}
                  title="标本借用与归还管理"
                  prototype="web_4"
                  batch="WA-3"
                  description="审核标本借用申请，办理实际借出登记与归还验收。"
                />
              }
            />
            <Route
              path="borrowings/:id"
              element={
                <PlaceholderRoute
                  permission={['borrowing.view']}
                  title="标本借用详情"
                  prototype="web_20"
                  batch="WA-3"
                  description="查看借用申请档案、私有证明材料、借出与归还流转记录。"
                />
              }
            />
            <Route
              path="content"
              element={
                <PlaceholderRoute
                  permission={['activity.view', 'article.view', 'article_category.view']}
                  title="科普内容与活动管理"
                  prototype="web_5"
                  batch="WA-3"
                  description="管理科普文章、文章分类、科普活动与活动报名名单。"
                />
              }
            />
            <Route
              path="content/activities/new"
              element={
                <PlaceholderRoute
                  permission={['activity.view']}
                  title="发布科普活动"
                  prototype="web_13"
                  batch="WA-3"
                  description="创建科普活动并设置举办时间、地点、报名时间与容量。"
                />
              }
            />
            <Route
              path="content/activities/:id/edit"
              element={
                <PlaceholderRoute
                  permission={['activity.view']}
                  title="编辑科普活动"
                  prototype="web_13"
                  batch="WA-3"
                  description="编辑科普活动内容、时间、容量与发布状态。"
                />
              }
            />
            <Route
              path="content/activities/:id/registrations"
              element={
                <PlaceholderRoute
                  permission={['activity.registration_view']}
                  title="活动报名名单"
                  prototype="web_21"
                  batch="WA-3"
                  description="查看活动报名统计与名单，审核报名并登记实际参加或爽约。"
                />
              }
            />
            <Route
              path="content/articles/new"
              element={
                <PlaceholderRoute
                  permission={['article.view']}
                  title="发布科普文章"
                  prototype="web_13"
                  batch="WA-3"
                  description="撰写并发布科普文章，设置分类、封面、摘要与置顶。"
                />
              }
            />
            <Route
              path="content/articles/:id/edit"
              element={
                <PlaceholderRoute
                  permission={['article.view']}
                  title="编辑科普文章"
                  prototype="web_13"
                  batch="WA-3"
                  description="编辑科普文章内容、封面、摘要与发布状态。"
                />
              }
            />
            <Route
              path="announcements"
              element={
                <PlaceholderRoute
                  permission={['announcement.view', 'banner.view']}
                  title="公告与首页轮播管理"
                  prototype="web_10"
                  batch="WA-3"
                  description="管理公告通知与首页轮播图，配置轮播目标与排序。"
                />
              }
            />

            {/* WA-4: 用户、管理员与 RBAC */}
            <Route
              path="users"
              element={
                <PlaceholderRoute
                  permission={['user.view', 'admin_user.view', 'role.view', 'operation_log.view']}
                  title="用户、角色权限与操作日志"
                  prototype="web_6"
                  batch="WA-4"
                  description="查询小程序注册用户、管理后台管理员、角色权限入口与系统操作日志。"
                />
              }
            />
            <Route
              path="users/:id"
              element={
                <PlaceholderRoute
                  permission={['user.view']}
                  title="校园用户详情档案"
                  prototype="web_22"
                  batch="WA-4"
                  description="查看校园用户基本资料、业务统计与预约、借用、活动报名记录。"
                />
              }
            />
            <Route
              path="rbac/roles"
              element={
                <PlaceholderRoute
                  permission={['role.view']}
                  title="角色与权限矩阵配置"
                  prototype="web_14"
                  batch="WA-4"
                  description="查看五类固定角色、权限矩阵与成员分配。"
                />
              }
            />

            {/* WA-5: 系统设置 */}
            <Route
              path="settings"
              element={
                <PlaceholderRoute
                  permission={['system_setting.view', 'visit_slot.view', 'visit_closed_date.view']}
                  title="系统设置与参观时段管理"
                  prototype="web_16"
                  batch="WA-5"
                  description="维护场馆资料、预约规则、参观时段与特殊闭馆日期。"
                />
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
