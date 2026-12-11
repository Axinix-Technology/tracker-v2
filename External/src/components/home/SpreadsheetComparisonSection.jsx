import React, { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { ScrollReveal } from '../motion';
import { WorkflowFlowSvg } from './WorkflowFlowSvg';
import { COMPARISON_CONTENT } from '../../data/homepageData';

/**
 * Beat 3: Make Customer Problems Relatable (SpreadsheetComparisonSection)
 * Combines the interactive Before/After toggle with a morphing SVG workflow path.
 */
export function SpreadsheetComparisonSection() {
  const [mode, setMode] = useState('unified'); // 'scattered' | 'unified'
  const isUnified = mode === 'unified';

  return (
    <section
      aria-labelledby="comparison-heading"
      className="w-full py-12 lg:py-16 border-b border-border bg-grey text-foreground"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 space-y-6">
        <ScrollReveal direction="up">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-royal dark:text-cyan">
                {COMPARISON_CONTENT.eyebrow}
              </p>
              <h2
                id="comparison-heading"
                className="font-serif font-bold text-2xl sm:text-4xl text-foreground tracking-[-0.015em] leading-[1.15]"
              >
                {COMPARISON_CONTENT.title}
              </h2>
              <p className="text-sm sm:text-base text-muted leading-relaxed">
                {COMPARISON_CONTENT.subtitle}
              </p>
            </div>

            {/* Accessible Segmented Toggle */}
            <div
              role="group"
              aria-label="Comparison view mode"
              className="inline-flex p-1 rounded-xl border border-border bg-card shadow-sm self-start lg:self-auto"
            >
              <button
                type="button"
                aria-pressed={!isUnified}
                onClick={() => setMode('scattered')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                  !isUnified
                    ? 'bg-slate-900 text-white dark:bg-white/15'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                {COMPARISON_CONTENT.modes.scattered}
              </button>
              <button
                type="button"
                aria-pressed={isUnified}
                onClick={() => setMode('unified')}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal ${
                  isUnified
                    ? 'bg-royal text-white'
                    : 'text-muted hover:text-foreground'
                }`}
              >
                {COMPARISON_CONTENT.modes.unified}
              </button>
            </div>
          </div>
        </ScrollReveal>

        {/* Morphing SVG Workflow Visual */}
        <WorkflowFlowSvg isUnified={isUnified} />

        {/* Clean Border-Divided Editorial Ledger Rows */}
        <div className="rounded-2xl border border-border bg-card divide-y divide-border shadow-sm">
          {COMPARISON_CONTENT.rows.map((row) => (
            <div
              key={row.topic}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 px-5 py-4 items-center"
            >
              <div className="md:col-span-4">
                <h3 className="text-sm font-semibold text-foreground">{row.topic}</h3>
              </div>
              <div className="md:col-span-8 flex items-start gap-3">
                {isUnified ? (
                  <CheckCircle2 size={18} className="text-teal shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertCircle size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <p className="text-sm sm:text-base text-foreground leading-relaxed">
                  {isUnified ? row.unified : row.scattered}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
