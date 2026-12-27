import React from 'react';
import { Breadcrumbs } from './ui/Breadcrumbs';
import { Badge } from './ui/Badge';
import { cn } from '../utils/cn';

export function PageBanner({
  title,
  subtitle,
  breadcrumbs = [],
  badge,
  badgeVariant = 'gold',
  initials,
  actions,
  children,
  className = '',
}) {
  return (
    <section
      className={cn(
        'py-8 sm:py-12 px-4 sm:px-8 lg:px-12 xl:px-16 border-b border-[var(--rule-hairline)] w-full bg-transparent text-[var(--ink-primary)]',
        className
      )}
    >
      <div className="max-w-[1600px] mx-auto">
        {breadcrumbs.length > 0 && (
          <Breadcrumbs items={breadcrumbs} className="text-[var(--ink-secondary)]" />
        )}

        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            {initials && (
              <div className="w-12 h-12 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] text-[var(--accent-primary)] flex items-center justify-center font-mono font-bold text-lg shrink-0 mt-1 sm:mt-0">
                {initials}
              </div>
            )}
            <div>
              {badge && (
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant={badgeVariant} size="sm">
                    {badge}
                  </Badge>
                </div>
              )}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--ink-primary)] tracking-[-0.03em] leading-[1.05]">
                {title}
              </h1>
            </div>
          </div>

          {actions && (
            <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto pt-2 sm:pt-0">
              {actions}
            </div>
          )}
        </div>

        {subtitle && (
          <p className="text-sm sm:text-base text-[var(--ink-secondary)] max-w-3xl mt-4 leading-relaxed">
            {subtitle}
          </p>
        )}

        {children}
      </div>
    </section>
  );
}
