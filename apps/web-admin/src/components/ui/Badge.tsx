import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

export type BadgeVariant =
  | 'neutral'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'outline';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-outline-variant bg-surface-container text-muted-foreground',
  primary: 'border-primary/20 bg-primary/10 text-primary',
  secondary: 'border-secondary/20 bg-secondary-container/35 text-secondary',
  success: 'border-success/20 bg-success-container text-on-success-container',
  warning: 'border-warning/20 bg-warning-container text-on-warning-container',
  danger: 'border-destructive/20 bg-destructive-container text-on-destructive-container',
  outline: 'border-outline-variant bg-transparent text-muted-foreground',
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-outline',
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  outline: 'bg-outline',
};

export function Badge({
  className,
  variant = 'neutral',
  size = 'md',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full border font-medium',
        size === 'sm' ? 'px-2 py-0.5 text-[11px] leading-4' : 'px-2.5 py-0.5 text-xs leading-[18px]',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {dot ? (
        <span
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_CLASSES[variant])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}

export default Badge;
