import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  KeyRound,
  Leaf,
  LogOut,
  Menu,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  NAV_GROUPS,
  getPageHeaderMeta,
} from '../../config/navigation';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { useToast } from '../ui/Toast';
import { ChangePasswordModal } from '../auth/ChangePasswordModal';

export function AppShell() {
  const { admin, roles, hasAnyPermission, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const header = getPageHeaderMeta(location.pathname);
  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => hasAnyPermission(item.permissions)),
  })).filter((group) => group.items.length > 0);

  const adminName = admin?.name || admin?.username || '管理员';
  const avatarText = adminName.slice(0, 1);
  const roleNames = roles.map((role) => role.name).filter(Boolean);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setLogoutOpen(false);
      toast.success('已安全退出登录');
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen ? (
        <div
          className="fixed inset-0 z-40 bg-inverse-surface/50 backdrop-blur-[2px] lg:hidden"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      {/* Botanical Herbarium left sidebar (240px) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-60 shrink-0 flex-col border-r border-outline-variant bg-surface-low transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0',
          sidebarOpen ? 'translate-x-0 shadow-float' : '-translate-x-full',
        )}
        aria-label="后台管理导航"
      >
        <div className="flex items-center gap-2.5 px-4 pb-4 pt-5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-card">
            <Sprout className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-base font-semibold leading-6 text-foreground">
              青麓标本馆后台
            </span>
            <span className="font-mono text-[11px] leading-4 text-muted-foreground">
              ADMIN v1.0
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-state hover:bg-surface-container hover:text-foreground lg:hidden"
            aria-label="收起导航菜单"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4" aria-label="后台管理菜单">
          {visibleGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <span className="px-3 pb-1 text-[11px] font-medium leading-4 tracking-[0.2px] text-muted-foreground">
                {group.label}
              </span>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium leading-5 transition-state',
                        isActive
                          ? 'bg-primary text-primary-foreground shadow-card'
                          : 'text-muted-foreground hover:bg-surface-container hover:text-foreground',
                      )
                    }
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-outline-variant p-4">
          <div className="flex items-start gap-2 rounded-md border border-outline-variant bg-card px-3 py-2.5">
            <Leaf className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-medium leading-4 text-foreground">青麓大学自然标本馆</p>
              <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                馆藏数字档案 · 全程安全审计
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-outline-variant bg-card/95 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-outline-variant bg-card text-foreground transition-state hover:bg-surface-low lg:hidden"
              aria-label="打开导航菜单"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] font-medium leading-4 text-muted-foreground sm:inline">
                  {header.groupLabel}
                </span>
                <span className="hidden text-outline sm:inline" aria-hidden="true">
                  /
                </span>
                <h1 className="truncate text-base font-semibold leading-6 text-foreground sm:text-[17px]">
                  {header.title}
                </h1>
              </div>
              <p className="hidden truncate text-xs leading-[18px] text-muted-foreground sm:block">
                {header.description}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden items-center gap-2.5 rounded-md border border-outline-variant bg-surface-low px-3 py-1.5 md:flex">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {avatarText}
              </span>
              <div className="flex min-w-0 flex-col">
                <span className="max-w-36 truncate text-xs font-semibold leading-4 text-foreground">
                  {adminName}
                </span>
                <span className="flex max-w-48 items-center gap-1 overflow-hidden">
                  {roleNames.length > 0 ? (
                    roleNames.slice(0, 2).map((roleName) => (
                      <Badge key={roleName} variant="primary" size="sm" className="px-1.5 py-0">
                        {roleName}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-[11px] text-muted-foreground">管理后台账号</span>
                  )}
                </span>
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              leftIcon={<KeyRound className="h-4 w-4" />}
              onClick={() => setPasswordOpen(true)}
              title="账号安全与修改密码"
              aria-label="修改登录密码"
            >
              <span className="hidden sm:inline">修改密码</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => setLogoutOpen(true)}
              aria-label="退出登录"
            >
              <span className="hidden sm:inline">退出登录</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">
            <Outlet />
          </div>
        </main>
      </div>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />

      <Modal
        open={logoutOpen}
        onClose={() => {
          if (!loggingOut) setLogoutOpen(false);
        }}
        dismissible={!loggingOut}
        size="sm"
        title="确认退出登录？"
        description="退出后将清除当前会话与页面缓存，需重新输入管理员账号和密码后才能进入管理后台。"
        footer={
          <>
            <Button variant="outline" onClick={() => setLogoutOpen(false)} disabled={loggingOut}>
              取消
            </Button>
            <Button
              variant="danger"
              loading={loggingOut}
              leftIcon={<ShieldCheck className="h-4 w-4" />}
              onClick={() => void handleLogout()}
            >
              确认退出
            </Button>
          </>
        }
      >
        <p className="text-sm leading-6 text-muted-foreground">
          当前登录账号：
          <span className="font-medium text-foreground">{adminName}</span>
          {roleNames.length > 0 ? `（${roleNames.join('、')}）` : ''}
        </p>
      </Modal>
    </div>
  );
}

export default AppShell;
