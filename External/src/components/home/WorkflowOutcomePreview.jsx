import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { CAPABILITIES_CONTENT } from '../../data/homepageData';

/**
 * WorkflowOutcomePreview
 * Beat 4 Illustrative Interface Preview for the active capability tab.
 * Uses structural workflow steps only—no fake names, metrics, or unbuilt connectors.
 */
export function WorkflowOutcomePreview({ activeTab }) {
  const shouldReduceMotion = useReducedMotion();

  if (!activeTab) return null;

  return (
    <div className="rounded-2xl border border-border bg-card shadow-lg shadow-slate-900/5 dark:shadow-black/30 overflow-hidden">
      {/* Top Preview Chrome */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border bg-grey">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-royal" aria-hidden="true" />
          <span className="text-xs font-semibold text-foreground">
            {activeTab.preview.header}
          </span>
        </div>
        <span className="text-[11px] font-medium text-muted">
          {CAPABILITIES_CONTENT.previewCaption}
        </span>
      </div>

      {/* Animated Content Body */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab.id}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="p-5 space-y-4"
        >
          {/* 3-Step Structural Workflow Sequence */}
          <div className="space-y-2.5">
            {activeTab.preview.steps.map((step, index) => (
              <div
                key={step.stage}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md bg-royal/10 text-royal dark:text-cyan text-xs font-bold flex items-center justify-center shrink-0">
                    {index + 1}
                  </span>
                  <div>
                    <span className="block text-sm font-semibold text-foreground">
                      {step.stage}
                    </span>
                    <span className="block text-xs text-muted">
                      {step.detail}
                    </span>
                  </div>
                </div>
                <CheckCircle2 size={16} className="text-teal shrink-0" aria-hidden="true" />
              </div>
            ))}
          </div>

          {/* Subtle Flow Footer */}
          <div className="pt-2 border-t border-border flex items-center justify-between text-xs text-muted">
            <span>Structured team workflow</span>
            <span className="inline-flex items-center gap-1 font-medium text-royal dark:text-cyan">
              <span>{activeTab.eyebrow}</span>
              <ArrowRight size={12} aria-hidden="true" />
            </span>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
