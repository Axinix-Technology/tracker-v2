import React, { forwardRef } from 'react';
import { cn } from '../../utils/cn';

export const Input = forwardRef(function Input(
  {
    label,
    error,
    helperText,
    icon: Icon,
    className = '',
    containerClassName = '',
    labelClassName = '',
    required = false,
    id,
    ...props
  },
  ref
) {
  const inputId = id || props.name || Math.random().toString(36).substr(2, 6);

  return (
    <div className={cn('w-full flex flex-col gap-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className={cn(
            'text-xs font-medium text-muted uppercase tracking-wider flex items-center justify-between',
            labelClassName
          )}
        >
          <span>
            {label} {required && <span className="text-red-400">*</span>}
          </span>
        </label>
      )}
      <div className="relative flex items-center">
        {Icon && (
          <div className="absolute left-3.5 pointer-events-none text-muted">
            <Icon size={16} />
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          className={cn(
            'w-full min-h-[44px] px-3.5 py-2.5 rounded-[4px] bg-[var(--surface-elevated)] border text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] text-sm transition-colors duration-150',
            'focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]',
            error ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : 'border-[var(--rule-hairline)] hover:border-[var(--ink-secondary)]',
            Icon ? 'pl-10' : '',
            className
          )}
          {...props}
        />
      </div>
      {error ? (
        <p className="text-xs text-red-400 font-medium tracking-wide">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-muted">{helperText}</p>
      ) : null}
    </div>
  );
});

export default Input;
