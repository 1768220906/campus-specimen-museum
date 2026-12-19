import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  CalendarCheck,
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  ShieldCheck,
  Sprout,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getDefaultRoute } from '../config/navigation';
import { ApiError, consumeFlashMessage, getApiErrorMessage } from '../lib/http';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

interface LoginFieldErrors {
  username?: string;
  password?: string;
}

function sanitizeRedirect(raw: string | null): string | null {
  if (!raw) return null;
  let value = raw.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    // keep raw value
  }
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/login')) {
    return null;
  }
  return value;
}

export function LoginPage() {
  const { status, isAuthenticated, login, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [formError, setFormError] = useState('');
  const [flashMessage, setFlashMessage] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'restoring') {
      return;
    }
    const message = consumeFlashMessage();
    if (message) {
      setFlashMessage(message);
    }
  }, [status]);

  const redirectTarget =
    sanitizeRedirect(searchParams.get('redirect')) ?? getDefaultRoute(hasPermission);

  if (status === 'restoring') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-card">
            <Sprout className="h-6 w-6 animate-pulse" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium text-foreground">正在验证管理员登录会话…</p>
          <p className="text-xs text-muted-foreground">请稍候，正在向管理后台核验当前身份</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');

    const nextErrors: LoginFieldErrors = {};
    const trimmedUsername = username.trim();

    if (!trimmedUsername) {
      nextErrors.username = '请输入管理员账号';
    } else if (trimmedUsername.length > 64) {
      nextErrors.username = '管理员账号长度不能超过 64 个字符';
    }

    if (!password) {
      nextErrors.password = '请输入登录密码';
    } else if (password.length < 8) {
      nextErrors.password = '登录密码长度不能少于 8 个字符';
    } else if (password.length > 100) {
      nextErrors.password = '登录密码长度不能超过 100 个字符';
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedUsername, password, rememberMe);
      setFlashMessage(null);
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 40103) {
          setFormError('账号或密码错误');
        } else if (error.code === 42901) {
          setFormError('登录尝试过于频繁，请稍后再试');
        } else {
          const errors = error.fieldErrors;
          const mapped: LoginFieldErrors = {};
          if (errors?.username?.[0]) mapped.username = errors.username[0];
          if (errors?.password?.[0]) mapped.password = errors.password[0];
          if (Object.keys(mapped).length > 0) {
            setFieldErrors(mapped);
          } else {
            setFormError(error.message || '登录失败，请稍后重试');
          }
        }
      } else {
        setFormError(getApiErrorMessage(error, '登录失败，请稍后重试'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* 左侧馆藏展厅视觉区 (web_7) */}
      <section className="relative hidden overflow-hidden bg-primary p-10 text-primary-foreground lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="parchment-grid pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-24 top-24 h-96 w-96 rounded-full bg-primary-container/70 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-secondary/25 blur-3xl"
          aria-hidden="true"
        />
        <Sprout
          className="pointer-events-none absolute -bottom-10 right-6 h-80 w-80 rotate-12 text-on-primary-container/20"
          strokeWidth={0.8}
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-primary-container text-primary-foreground">
            <Sprout className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="flex flex-col">
            <span className="text-lg font-semibold leading-6">青麓大学自然标本馆</span>
            <span className="font-mono text-[11px] leading-4 text-on-primary-container">
              BOTANICAL HERBARIUM · DIGITAL ARCHIVE
            </span>
          </div>
        </div>

        <div className="relative z-10 flex max-w-lg flex-col gap-5">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1 text-xs font-medium text-primary-foreground/90">
            <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
            校园标本馆数字管理平台 · Web 管理后台
          </span>
          <h1 className="font-display text-[42px] font-bold leading-[52px] tracking-[-0.5px] text-primary-foreground xl:text-[48px] xl:leading-[58px]">
            校园标本馆
            <br />
            数字管理平台
          </h1>
          <p className="max-w-md text-[15px] leading-6 text-primary-foreground/85">
            面向馆藏管理人员与系统管理员，集中处理标本建档、库存盘点、参观预约审核与教学借用归还，让每一份馆藏档案清晰可溯。
          </p>

          <div className="mt-2 grid grid-cols-2 gap-3">
            {[
              { icon: Leaf, label: '标本档案与图集管理' },
              { icon: Boxes, label: '库存四计数与异常处理' },
              { icon: CalendarCheck, label: '参观预约与到馆核验' },
              { icon: ShieldCheck, label: 'RBAC 权限与安全审计' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-md border border-primary-foreground/15 bg-primary-foreground/10 px-3 py-2.5"
                >
                  <Icon className="h-4 w-4 shrink-0 text-on-primary-container" aria-hidden="true" />
                  <span className="text-xs font-medium leading-5 text-primary-foreground/90">
                    {item.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-[11px] leading-4 text-primary-foreground/60">
          <span>青麓大学自然标本馆 · 馆藏数字档案</span>
          <span className="font-mono">ADMIN v1.0</span>
        </div>
      </section>

      {/* 右侧登录表单区 */}
      <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          {/* 移动端品牌标识 */}
          <div className="mb-6 flex items-center gap-2.5 lg:hidden">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-card">
              <Sprout className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-semibold leading-6 text-foreground">
                青麓大学自然标本馆
              </span>
              <span className="font-mono text-[11px] leading-4 text-muted-foreground">
                ADMIN v1.0
              </span>
            </div>
          </div>

          <div className="surface-enter flex flex-col gap-6 rounded-lg border border-outline-variant bg-card p-6 text-card-foreground shadow-card sm:p-8">
            <header className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
                Administrator Sign In
              </span>
              <h2 className="text-[22px] font-semibold leading-7 text-foreground">
                管理员账号登录
              </h2>
              <p className="text-sm leading-[22px] text-muted-foreground">
                请输入校园管理员工号或后台分配账号
              </p>
            </header>

            {flashMessage ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-warning/25 bg-warning-container/70 px-3 py-2.5 text-xs leading-5 text-on-warning-container"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{flashMessage}</span>
              </div>
            ) : null}

            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            ) : null}

            <form className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)} noValidate>
              <Input
                label="管理员账号"
                name="username"
                type="text"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  if (fieldErrors.username) {
                    setFieldErrors((prev) => ({ ...prev, username: undefined }));
                  }
                }}
                placeholder="请输入管理员账号"
                autoComplete="username"
                autoFocus
                leftIcon={UserRound}
                error={fieldErrors.username}
                disabled={submitting}
              />

              <Input
                label="登录密码"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                placeholder="请输入登录密码"
                autoComplete="current-password"
                leftIcon={LockKeyhole}
                error={fieldErrors.password}
                disabled={submitting}
                rightAdornment={
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-state hover:bg-surface-container hover:text-foreground"
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />

              <div className="flex items-center justify-between">
                <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    disabled={submitting}
                    className="h-4 w-4 rounded-sm border-outline-variant accent-primary"
                  />
                  <span>保持登录状态</span>
                </label>
                <span className="text-[11px] text-outline">仅限授权管理员使用</span>
              </div>

              <Button
                type="submit"
                size="lg"
                loading={submitting}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                className="mt-1 w-full"
              >
                登录后台管理系统
              </Button>
            </form>

            <footer className="flex items-start gap-2 border-t border-outline-variant pt-4 text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <p className="text-xs leading-[18px]">
                所有登录与关键业务操作均将自动记入系统安全审计日志。如忘记密码，请联系超级管理员重置初始密码。
              </p>
            </footer>
          </div>

          <p className="mt-5 text-center text-[11px] leading-4 text-muted-foreground">
            青麓大学自然标本馆 · 校园标本馆数字管理平台
          </p>
        </div>
      </main>
    </div>
  );
}

export default LoginPage;
