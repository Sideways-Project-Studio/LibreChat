import type { ButtonHTMLAttributes, ReactNode } from 'react';
import cn from '~/utils/cn';

type DashboardButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline';
  children: ReactNode;
};

export function DashboardButton({
  variant = 'outline',
  className,
  children,
  ...props
}: DashboardButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors',
        variant === 'primary'
          ? 'bg-primary text-primary-foreground hover:bg-primary/90'
          : 'border border-border-medium bg-surface-primary text-text-primary hover:bg-surface-hover',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function DashboardSpinner() {
  return (
    <span
      className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent"
      aria-hidden="true"
    />
  );
}
