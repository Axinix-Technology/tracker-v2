import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { ANNOUNCEMENTS } from '../api/data';

export function AnnouncementBar() {
  const [index, setIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (dismissed) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % ANNOUNCEMENTS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <aside
      aria-label="Announcement"
      className="bg-[var(--surface-subtle)] border-b border-[var(--rule-hairline)] py-2 px-4 text-center font-mono text-[11px] tracking-[0.08em] uppercase text-[var(--ink-secondary)] select-none relative"
    >
      <div className="max-w-[1600px] mx-auto px-8 flex items-center justify-center gap-2">
        <span className="text-[var(--accent-primary)] font-bold" aria-hidden="true">//</span>
        <p className="truncate">{ANNOUNCEMENTS[index]}</p>
      </div>

      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="absolute right-3 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] inline-flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] rounded-[4px] transition-colors cursor-pointer"
        aria-label="Dismiss banner"
      >
        <X size={13} />
      </button>
    </aside>
  );
}
