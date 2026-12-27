import React, { forwardRef } from 'react';
import { cn } from '../../utils/cn';

export const Textarea = forwardRef(function Textarea(
  {
    label,
    error,
    helperText,
    rows = 4,
    className = '',
    containerClassName = '',
    labelClassName = '',
    required = false,
    id,
    ...props
  },
  ref
) {
  const textareaId = id || props.name || Math.random().toString(36).substr(2, 6);

  return (
    <div className={cn('w-full flex flex-col gap-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={textareaId}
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
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        required={required}
        className={cn(
          'w-full px-3.5 py-2.5 rounded-[4px] bg-[var(--surface-elevated)] border text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] text-sm transition-colors duration-150 resize-y',
          'focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:border-[var(--accent-primary)]',
          error ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : 'border-[var(--rule-hairline)] hover:border-[var(--ink-secondary)]',
          className
        )}
        {...props}
      />
      {error ? (
        <p className="text-xs text-red-400 font-medium tracking-wide">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-muted">{helperText}</p>
      ) : null}
    </div>
  );
});

export default Textarea;
