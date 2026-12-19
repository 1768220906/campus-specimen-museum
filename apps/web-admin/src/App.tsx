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
import { SpecimensPage } from './pages/SpecimensPage';
import { SpecimenFormPage } from './pages/SpecimenFormPage';
import { SpecimenCategoriesPage } from './pages/SpecimenCategoriesPage';
import { InventoryPage } from './pages/InventoryPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { ReservationDetailPage } from './pages/ReservationDetailPage';
import { BorrowingsPage } from './pages/BorrowingsPage';
import { BorrowingDetailPage } from './pages/BorrowingDetailPage';
import { ContentPage } from './pages/ContentPage';
import { ActivityFormPage } from './pages/ActivityFormPage';
import { ArticleFormPage } from './pages/ArticleFormPage';
import { ActivityRegistrationsPage } from './pages/ActivityRegistrationsPage';
import { AnnouncementsPage } from './pages/AnnouncementsPage';
import { UsersPage } from './pages/UsersPage';
import { UserDetailPage } from './pages/UserDetailPage';
import { RbacRolesPage } from './pages/RbacRolesPage';
import { SettingsPage } from './pages/SettingsPage';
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

            {/* WA-2: 标本、分类与库存 */}
            <Route
              path="specimens"
              element={
                <RequirePermission anyOf={['specimen.view']}>
                  <SpecimensPage />
                </RequirePermission>
              }
            />
            <Route
              path="specimens/new"
              element={
                <RequirePermission anyOf={['specimen.create']}>
                  <SpecimenFormPage />
                </RequirePermission>
              }
            />
            <Route
              path="specimens/:id/edit"
              element={
                <RequirePermission anyOf={['specimen.view', 'specimen.update']}>
                  <SpecimenFormPage />
                </RequirePermission>
              }
            />
            <Route
              path="specimen-categories"
              element={
                <RequirePermission anyOf={['specimen_category.view']}>
                  <SpecimenCategoriesPage />
                </RequirePermission>
              }
            />
            <Route
              path="inventory"
              element={
                <RequirePermission anyOf={['inventory.view']}>
                  <InventoryPage />
                </RequirePermission>
              }
            />

            {/* WA-3: 参观预约与标本借用 */}
            <Route
              path="reservations"
              element={
                <RequirePermission anyOf={['visit_reservation.view']}>
                  <ReservationsPage />
                </RequirePermission>
              }
            />
            <Route
              path="reservations/:id"
              element={
                <RequirePermission anyOf={['visit_reservation.view']}>
                  <ReservationDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="borrowings"
              element={
                <RequirePermission anyOf={['borrowing.view']}>
                  <BorrowingsPage />
                </RequirePermission>
              }
            />
            <Route
              path="borrowings/:id"
              element={
                <RequirePermission anyOf={['borrowing.view']}>
                  <BorrowingDetailPage />
                </RequirePermission>
              }
            />

            {/* WA-4: 科普活动、文章与公告轮播 */}
            <Route
              path="content"
              element={
                <RequirePermission anyOf={['activity.view', 'article.view', 'article_category.view']}>
                  <ContentPage />
                </RequirePermission>
              }
            />
            <Route
              path="content/activities/new"
              element={
                <RequirePermission anyOf={['activity.create']}>
                  <ActivityFormPage />
                </RequirePermission>
              }
            />
            <Route
              path="content/activities/:id/edit"
              element={
                <RequirePermission anyOf={['activity.view', 'activity.update']}>
                  <ActivityFormPage />
                </RequirePermission>
              }
            />
            <Route
              path="content/activities/:id/registrations"
              element={
                <RequirePermission anyOf={['activity.registration_view']}>
                  <ActivityRegistrationsPage />
                </RequirePermission>
              }
            />
            <Route
              path="content/articles/new"
              element={
                <RequirePermission anyOf={['article.create']}>
                  <ArticleFormPage />
                </RequirePermission>
              }
            />
            <Route
              path="content/articles/:id/edit"
              element={
                <RequirePermission anyOf={['article.view', 'article.update']}>
                  <ArticleFormPage />
                </RequirePermission>
              }
            />
            <Route
              path="announcements"
              element={
                <RequirePermission anyOf={['announcement.view', 'banner.view']}>
                  <AnnouncementsPage />
                </RequirePermission>
              }
            />

            {/* WA-5: 用户、管理员、RBAC 权限矩阵与系统设置 */}
            <Route
              path="users"
              element={
                <RequirePermission anyOf={['user.view', 'admin_user.view', 'role.view', 'operation_log.view']}>
                  <UsersPage />
                </RequirePermission>
              }
            />
            <Route
              path="users/:id"
              element={
                <RequirePermission anyOf={['user.view']}>
                  <UserDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="rbac/roles"
              element={
                <RequirePermission anyOf={['role.view']}>
                  <RbacRolesPage />
                </RequirePermission>
              }
            />
            <Route
              path="settings"
              element={
                <RequirePermission anyOf={['system_setting.view', 'visit_slot.view', 'visit_closed_date.view']}>
                  <SettingsPage />
                </RequirePermission>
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
