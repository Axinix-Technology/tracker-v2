import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Clock, FileText, Layers, Wrench } from 'lucide-react';
import { HERO_CONTENT } from '../../data/homepageData';

const TONE_CLASSES = {
  teal: 'bg-[#05B292]/15 text-[#2DD4BF] border-[#05B292]/35',
  gold: 'bg-[#E5C378]/15 text-[#E5C378] border-[#E5C378]/35',
  cyan: 'bg-[#1CC7F4]/15 text-[#1CC7F4] border-[#1CC7F4]/35',
};

const ICON_BY_INDEX = [CheckCircle2, Clock, FileText];

/**
 * HeroOperationsSnapshot
 * Beat 1 Dual-Capability Illustrative Preview on #061126 obsidian.
 * Visually separates Workhub Platform from Custom Engineering with structural-only states.
 */
export function HeroOperationsSnapshot() {
  const shouldReduceMotion = useReducedMotion();
  const { previewCaption, workhubCard, customCard } = HERO_CONTENT;

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.15, ease: [0.21, 0.47, 0.32, 0.98] }}
      className="w-full max-w-[540px] mx-auto lg:ml-auto space-y-3"
      aria-label={previewCaption}
    >
      {/* Explicit Honest Preview Label */}
      <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400 px-1">
        <span>{previewCaption}</span>
        <span className="text-slate-400">2 Core Offerings</span>
      </div>

      {/* Card 1: Workhub Platform (Visually Distinct) */}
      <div className="rounded-xl border border-white/15 bg-[#0A1938]/90 backdrop-blur-md p-4 shadow-xl shadow-black/30">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#0E77C6]/25 border border-[#1CC7F4]/30 flex items-center justify-center text-[#1CC7F4]">
              <Layers size={15} />
            </span>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#1CC7F4]">
                {workhubCard.badge}
              </span>
              <span className="block text-sm font-semibold text-white">
                {workhubCard.title}
              </span>
            </div>
          </div>
          <span className="text-[11px] font-medium text-slate-300 px-2 py-0.5 rounded bg-white/5 border border-white/10">
            Ready-to-Use
          </span>
        </div>

        <ul className="mt-3 space-y-2">
          {workhubCard.items.map((item, idx) => {
            const Icon = ICON_BY_INDEX[idx] || CheckCircle2;
            return (
              <li
                key={item.label}
                className="flex items-center justify-between gap-3 rounded-lg bg-[#061126]/70 border border-white/10 px-3 py-2"
              >
                <div className="flex items-center gap-2.5 text-sm text-slate-200 font-medium">
                  <Icon size={15} className="text-slate-300 shrink-0" />
                  <span>{item.label}</span>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    TONE_CLASSES[item.tone] || TONE_CLASSES.cyan
                  }`}
                >
                  {item.status}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Card 2: Custom Engineering (Visually Distinct Header & Tag) */}
      <div className="rounded-xl border border-[#E5C378]/30 bg-[#08152E]/95 backdrop-blur-md p-4 shadow-lg shadow-black/25">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-[#E5C378]/15 border border-[#E5C378]/35 flex items-center justify-center text-[#E5C378] shrink-0 mt-0.5">
              <Wrench size={15} />
            </span>
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#E5C378]">
                {customCard.badge}
              </span>
              <span className="block text-sm font-semibold text-white mt-0.5">
                {customCard.title}
              </span>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {customCard.summary}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#E5C378] px-2 py-0.5 rounded bg-[#E5C378]/10 border border-[#E5C378]/25 shrink-0">
            Tailored Build
          </span>
        </div>
      </div>
    </motion.div>
  );
}
