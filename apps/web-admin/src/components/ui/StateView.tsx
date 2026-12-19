import type { ReactNode } from 'react';
import {
  AlertTriangle,
  Archive,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './Button';

export type StateViewKind = 'loading' | 'empty' | 'error' | 'forbidden';

export interface StateViewProps {
  kind: StateViewKind;
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

const DEFAULT_COPY: Record<StateViewKind, { title: string; description: string }> = {
  loading: { title: '正在加载数据…', description: '请稍候，正在从管理后台获取最新信息。' },
  empty: { title: '暂无数据', description: '当前条件下没有可展示的记录。' },
  error: { title: '数据加载失败', description: '请检查网络连接或稍后重试。' },
  forbidden: {
    title: '无权访问该模块',
    description: '当前账号无权访问该模块，请联系超级管理员。',
  },
};

export function StateView({
  kind,
  title,
  description,
  onRetry,
  retryLabel = '重新加载',
  action,
  className,
  compact = false,
}: StateViewProps) {
  const copy = DEFAULT_COPY[kind];

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-outline-variant bg-card px-6 text-center',
        compact ? 'min-h-40 py-6' : 'min-h-64 py-12',
        className,
      )}
      role={kind === 'error' || kind === 'forbidden' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <div
        className={cn(
          'mb-4 inline-flex items-center justify-center rounded-full',
          compact ? 'h-10 w-10' : 'h-14 w-14',
          kind === 'loading' && 'bg-primary/10 text-primary',
          kind === 'empty' && 'bg-surface-container text-muted-foreground',
          kind === 'error' && 'bg-destructive-container text-destructive',
          kind === 'forbidden' && 'bg-warning-container text-warning',
        )}
      >
        {kind === 'loading' ? (
          <Loader2 className={cn('animate-spin', compact ? 'h-5 w-5' : 'h-6 w-6')} aria-hidden="true" />
        ) : kind === 'empty' ? (
          <Archive className={compact ? 'h-5 w-5' : 'h-6 w-6'} aria-hidden="true" />
        ) : kind === 'error' ? (
          <AlertTriangle className={compact ? 'h-5 w-5' : 'h-6 w-6'} aria-hidden="true" />
        ) : (
          <ShieldAlert className={compact ? 'h-5 w-5' : 'h-6 w-6'} aria-hidden="true" />
        )}
      </div>

      <h3 className="text-base font-semibold text-foreground">{title ?? copy.title}</h3>
      <div className="mt-1 max-w-md text-xs leading-[18px] text-muted-foreground">
        {description ?? copy.description}
      </div>

      {action || (kind === 'error' && onRetry) ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {action}
          {kind === 'error' && onRetry ? (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={onRetry}
            >
              {retryLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function LoadingState(props: Omit<StateViewProps, 'kind'>) {
  return <StateView kind="loading" {...props} />;
}

export function EmptyState(props: Omit<StateViewProps, 'kind'>) {
  return <StateView kind="empty" {...props} />;
}

export function ErrorState(props: Omit<StateViewProps, 'kind'>) {
  return <StateView kind="error" {...props} />;
}

export function ForbiddenState(props: Omit<StateViewProps, 'kind'>) {
  return <StateView kind="forbidden" {...props} />;
}

export default StateView;
