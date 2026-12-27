import React from 'react';
import { cn } from '../../utils/cn';

const baseStyles =
  'inline-flex items-center justify-center font-medium transition-colors duration-150 rounded-[4px] min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-canvas)] disabled:opacity-50 disabled:cursor-not-allowed select-none cursor-pointer';

const variants = {
  primary:
    'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast-ink)] border border-[var(--accent-primary)] font-semibold',
  gold:
    'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast-ink)] border border-[var(--accent-primary)] font-semibold',
  outline:
    'bg-transparent border border-[var(--rule-hairline)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]',
  ghost:
    'bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] border border-transparent',
  danger: 'bg-red-600 hover:bg-red-700 text-white border border-red-600',
};

const sizes = {
  sm: 'text-xs px-3 py-2 gap-1.5',
  md: 'text-sm px-4 py-2.5 gap-2',
  lg: 'text-sm px-6 py-3 gap-2 font-semibold',
};

export function buttonVariants({ variant = 'primary', size = 'md', className = '' } = {}) {
  return cn(baseStyles, variants[variant] || variants.primary, sizes[size] || sizes.md, className);
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  className = '',
  disabled = false,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={buttonVariants({ variant, size, className })}
      {...props}
    >
      {isLoading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          ></path>
        </svg>
      )}
      {children}
    </button>
  );
}
