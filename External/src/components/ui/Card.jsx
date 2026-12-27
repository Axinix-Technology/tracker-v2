import React from 'react';
import { cn } from '../../utils/cn';

export function Card({
  children,
  className = '',
  interactive = false,
  as: Component = 'div',
  ...props
}) {
  return (
    <Component
      className={cn(
        'bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] rounded-none p-6 relative transition-colors duration-150',
        interactive && 'hover:border-[var(--accent-primary)] cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </Component>
  );
}
