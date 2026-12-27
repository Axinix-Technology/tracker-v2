import React from 'react';
import { WHY_CHOOSE_US } from '../api/data';
import { cn } from '../utils/cn';

export function WhyChooseUsGrid({ items = WHY_CHOOSE_US.slice(0, 4), className = '' }) {
  return (
    <div
      className={cn(
        'border-t border-b border-[var(--rule-hairline)] divide-y divide-[var(--rule-hairline)] text-left',
        className
      )}
    >
      {items.map((item, idx) => (
        <div
          key={idx}
          className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-baseline"
        >
          <div className="md:col-span-2 font-mono text-xs tracking-[0.14em] uppercase text-[var(--accent-primary)]">
            0{idx + 1}
          </div>
          <h3 className="md:col-span-4 text-base sm:text-lg font-bold text-[var(--ink-primary)] tracking-tight">
            {item.title}
          </h3>
          <p className="md:col-span-6 text-sm text-[var(--ink-secondary)] leading-relaxed">
            {item.description}
          </p>
        </div>
      ))}
    </div>
  );
}

export default WhyChooseUsGrid;
