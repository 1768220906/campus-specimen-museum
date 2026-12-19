import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastItem extends Required<Omit<ToastOptions, 'description'>> {
  id: string;
  description?: string;
}

interface ToastContextValue {
  toast: (options: ToastOptions | string) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; iconClass: string; barClass: string }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-success',
    barClass: 'bg-success',
  },
  error: {
    icon: XCircle,
    iconClass: 'text-destructive',
    barClass: 'bg-destructive',
  },
  warning: {
    icon: AlertTriangle,
    iconClass: 'text-warning',
    barClass: 'bg-warning',
  },
  info: {
    icon: Info,
    iconClass: 'text-primary',
    barClass: 'bg-primary',
  },
};

let toastSequence = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (options: ToastOptions | string): string => {
      const normalized: ToastOptions =
        typeof options === 'string' ? { title: options } : options;
      const id = `toast-${Date.now()}-${++toastSequence}`;
      const item: ToastItem = {
        id,
        title: normalized.title,
        description: normalized.description,
        variant: normalized.variant ?? 'info',
        duration: normalized.duration ?? (normalized.variant === 'error' ? 5500 : 4000),
      };

      setToasts((prev) => [...prev.slice(-3), item]);

      const timer = window.setTimeout(() => {
        dismiss(id);
      }, item.duration);
      timers.current.set(id, timer);

      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const timerMap = timers.current;
    return () => {
      timerMap.forEach((timer) => window.clearTimeout(timer));
      timerMap.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      toast,
      success: (title, description) => toast({ title, description, variant: 'success' }),
      error: (title, description) => toast({ title, description, variant: 'error' }),
      warning: (title, description) => toast({ title, description, variant: 'warning' }),
      info: (title, description) => toast({ title, description, variant: 'info' }),
      dismiss,
    }),
    [toast, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined'
        ? createPortal(
            <div
              className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-3"
              aria-live="polite"
              aria-atomic="false"
            >
              {toasts.map((item) => {
                const style = VARIANT_STYLES[item.variant];
                const Icon = style.icon;
                return (
                  <div
                    key={item.id}
                    role={item.variant === 'error' ? 'alert' : 'status'}
                    className="toast-enter pointer-events-auto relative flex gap-3 overflow-hidden rounded-lg border border-outline-variant bg-card p-4 pr-10 text-card-foreground shadow-float"
                  >
                    <span
                      className={cn('absolute inset-y-0 left-0 w-1', style.barClass)}
                      aria-hidden="true"
                    />
                    <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', style.iconClass)} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">{item.title}</p>
                      {item.description ? (
                        <p className="mt-0.5 break-words text-xs leading-5 text-muted-foreground">
                          {item.description}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => dismiss(item.id)}
                      className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-state hover:bg-surface-container hover:text-foreground"
                      aria-label="关闭提示"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast 必须在 ToastProvider 内使用');
  }
  return context;
}

export default ToastProvider;
