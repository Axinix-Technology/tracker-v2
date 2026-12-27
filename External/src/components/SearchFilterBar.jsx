import React from 'react';
import { Search } from 'lucide-react';
import { Input } from './ui/Input';

export function SearchFilterBar({
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search items...',
  categories = [],
  selectedCategory,
  onCategoryChange,
  count,
  countLabel = 'results',
}) {
  return (
    <div className="space-y-6 mb-8">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="w-full sm:max-w-md">
          <Input
            type="text"
            icon={Search}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => onSearchChange?.(e.target.value)}
            className="rounded-[4px] py-2.5 text-xs sm:text-sm"
          />
        </div>

        {typeof count === 'number' && (
          <div className="font-mono text-xs text-[var(--ink-secondary)]">
            SHOWING <b className="text-[var(--accent-primary)]">{count}</b> {countLabel.toUpperCase()}
          </div>
        )}
      </div>

      {categories.length > 0 && onCategoryChange && (
        <div className="flex flex-wrap gap-2">
          {categories.map((cat, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onCategoryChange(cat)}
              className={`min-h-[44px] px-3.5 py-2 rounded-[4px] font-mono text-xs uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast-ink)] border border-[var(--accent-primary)] font-semibold'
                  : 'bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
