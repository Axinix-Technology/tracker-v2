import React from 'react';
import { cn } from '../../utils/cn';

export function Badge({
  children,
  variant = 'soft',
  size = 'md',
  className = '',
  ...props
}) {
  const variants = {
    soft: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] border border-[var(--rule-hairline)]',
    gold: 'bg-[var(--surface-subtle)] text-[var(--accent-primary)] border border-[var(--rule-hairline)]',
    royal: 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)] border border-[var(--accent-primary)]',
    success: 'bg-[var(--surface-subtle)] text-[var(--accent-primary)] border border-[var(--rule-hairline)]',
    neutral: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] border border-[var(--rule-hairline)]',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-1 rounded-[4px] font-mono uppercase tracking-[0.12em] font-medium',
    md: 'text-xs px-2.5 py-1 rounded-[4px] font-mono uppercase tracking-[0.12em] font-medium',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 leading-none select-none',
        variants[variant] || variants.soft,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
