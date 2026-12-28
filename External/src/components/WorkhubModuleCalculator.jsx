import React from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Receipt,
  CheckSquare,
  Headphones,
  TrendingUp,
  Box,
  UserPlus,
  Bell,
  Layers,
} from 'lucide-react';

const UNIO_MODULES = [
  {
    code: '01',
    name: 'Attendance & Shift Hub',
    icon: Clock,
    description: 'Biometric and mobile punch-ins, shift schedules, late rules, and leave approvals.',
  },
  {
    code: '02',
    name: 'Payroll Engine',
    icon: Receipt,
    description: 'Automated salary runs, statutory deductions, overtime math, and digital payslips.',
  },
  {
    code: '03',
    name: 'Tasks & Sprints',
    icon: CheckSquare,
    description: 'Project boards, daily task assignments, due dates, and team workload visibility.',
  },
  {
    code: '04',
    name: 'Helpdesk & Tickets',
    icon: Headphones,
    description: 'Internal and client support queues, SLA timers, and linked task escalations.',
  },
  {
    code: '05',
    name: 'CRM & Billing',
    icon: TrendingUp,
    description: 'Lead pipelines, client directory, quotations, and GST-compliant invoicing.',
  },
  {
    code: '06',
    name: 'Asset & Inventory',
    icon: Box,
    description: 'Company asset allocation, stock movement tracking, and maintenance logs.',
  },
  {
    code: '07',
    name: 'Recruitment & Onboarding',
    icon: UserPlus,
    description: 'Job requisitions, candidate pipelines, interview stages, and onboarding checklists.',
  },
  {
    code: '08',
    name: 'Approvals & Alerts',
    icon: Bell,
    description: 'Role-based approval workflows with real-time push and in-app notifications.',
  },
];

/**
 * UNIOModuleCalculator (UNIO Modules Showcase)
 * Lists the actual modules inside UNIO without exposing private package or pricing matrices.
 */
export function UNIOModuleCalculator() {
  return (
    <section className="py-12 sm:py-16 px-4 sm:px-8 lg:px-12 xl:px-16 max-w-[1600px] mx-auto w-full relative overflow-x-clip">
      <div className="max-w-3xl space-y-3 mb-10">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[var(--surface-subtle)] text-[var(--accent-primary)] text-[12px] leading-[16px] font-mono uppercase tracking-[0.12em] border border-[var(--rule-hairline)]">
          <Layers size={13} />
          <span>Core UNIO Modules</span>
        </div>
        <h2 className="text-[28px] leading-[32px] sm:text-[36px] sm:leading-[40px] font-bold text-[var(--ink-primary)] tracking-[-0.025em]">
          Eight Connected Modules on One Database
        </h2>
        <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
          Start with the modules your team needs today and activate others on the same isolated database as you grow.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {UNIO_MODULES.map((mod) => {
          const Icon = mod.icon;
          return (
            <motion.div
              key={mod.code}
              whileHover={{ y: -3 }}
              transition={{ duration: 0.167, ease: 'steps(4, end)' }}
              className="rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent-primary)] transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[12px] leading-[16px] font-mono uppercase tracking-[0.14em] text-[var(--ink-tertiary)]">
                  {mod.code}
                </span>
                <div className="w-8 h-8 rounded-[4px] bg-[var(--surface-subtle)] border border-[var(--rule-hairline)] text-[var(--accent-primary)] flex items-center justify-center">
                  <Icon size={16} />
                </div>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-[20px] leading-[24px] font-bold text-[var(--ink-primary)]">
                  {mod.name}
                </h3>
                <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
                  {mod.description}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
