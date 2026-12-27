import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

const INDUSTRY_SCENES = {
  textile: {
    title: 'Textiles & Garments — End-to-End Business Flow',
    subtitle: 'From factory batch to warehouse shelf, branch counter, and online storefront.',
    accent: '#10B981',
    image: '/images/industries/textile-retail.jpg',
    imageAlt: 'Modern textile and garment showroom with organized fabric shelves and POS billing counter',
    stages: [
      { step: '01', title: 'Mill & Loom', detail: 'Fabric lots & supplier inward' },
      { step: '02', title: 'Warehouse Stock', detail: 'Barcode tags & rack counts' },
      { step: '03', title: 'Branch Billing', detail: 'Counter POS & GST invoices' },
      { step: '04', title: 'Online Storefront', detail: 'Live stock & doorstep orders' },
    ],
  },
  UNIO: {
    title: 'Teams & Organizations — Daily UNIO Flow',
    subtitle: 'One shared workspace connecting daily attendance, team approvals, payroll, and client billing.',
    accent: '#1CC7F4',
    image: '/images/industries/UNIO-org.jpg',
    imageAlt: 'Modern enterprise office floor with team workstations and glass meeting room',
    stages: [
      { step: '01', title: 'Attendance', detail: 'Daily check-in & shift roster' },
      { step: '02', title: 'Tasks & Approvals', detail: 'Work queues & manager sign-offs' },
      { step: '03', title: 'Payroll', detail: 'Auto salary runs & payslips' },
      { step: '04', title: 'CRM & Invoices', detail: 'Client quotes & payment ledger' },
    ],
  },
  restaurant: {
    title: 'Cafes & Restaurants — Counter-to-Closing Flow',
    subtitle: 'Fast counter billing connected to kitchen prep, ingredient stock, and evening settlement.',
    accent: '#F59E0B',
    image: '/images/industries/cafe-pos.jpg',
    imageAlt: 'Modern specialty cafe counter with touchscreen POS terminal, receipt printer, and espresso machine',
    stages: [
      { step: '01', title: 'Counter POS', detail: '15-second order & UPI pay' },
      { step: '02', title: 'Kitchen / KOT', detail: 'Instant prep & order queue' },
      { step: '03', title: 'Inventory', detail: 'Ingredients & supplier alerts' },
      { step: '04', title: 'Daily Settlement', detail: 'Cash, UPI & item summary' },
    ],
  },
  education: {
    title: 'Schools & Campuses — Parent-to-Admin Flow',
    subtitle: 'Real-time student safety updates, parent communication, and school administration in one place.',
    accent: '#38BDF8',
    image: '/images/industries/school-campus.jpg',
    imageAlt: 'Modern school campus courtyard with parent checking smartphone and school bus',
    stages: [
      { step: '01', title: 'Gate & Bus Tracking', detail: 'Live pickup & campus check-in' },
      { step: '02', title: 'Parent App', detail: 'Instant attendance & notices' },
      { step: '03', title: 'Fee & Events Admin', detail: 'Fee receipts & school calendar' },
    ],
  },
};

const ALIAS_MAP = {
  'retail-erp': 'textile',
  retail: 'textile',
  manufacturing: 'textile',
  wholesale: 'textile',
  jewellery: 'textile',
  'ecommerce-biz': 'textile',
  'chai-pos': 'restaurant',
  hospitality: 'restaurant',
  school: 'education',
  'services-biz': 'UNIO',
  healthcare: 'UNIO',
  construction: 'UNIO',
  logistics: 'textile',
  automobile: 'textile',
  'beauty-salon': 'restaurant',
  'real-estate': 'UNIO',
};

export function resolveIndustryFlow(industryId, industry = null) {
  const key = ALIAS_MAP[industryId] || industryId;
  if (INDUSTRY_SCENES[key] && key === industryId) {
    return INDUSTRY_SCENES[key];
  }

  const baseScene = INDUSTRY_SCENES[key] || INDUSTRY_SCENES.UNIO;
  if (!industry) {
    return INDUSTRY_SCENES[key] || INDUSTRY_SCENES.UNIO;
  }

  const features = industry.features || [];
  const stages = (features.length ? features.slice(0, 4) : baseScene.stages.map((s) => s.title)).map(
    (feat, idx) => ({
      step: `0${idx + 1}`,
      title: typeof feat === 'string' && feat.length > 36 ? `${feat.slice(0, 34).trim()}…` : feat,
      detail: industry.category || 'Connected Workflow',
    })
  );

  return {
    title: `${industry.name} — Everyday Operations Flow`,
    subtitle: industry.subtitle || baseScene.subtitle,
    accent: baseScene.accent,
    image: baseScene.image,
    imageAlt: `${industry.name} modern business operations`,
    stages,
  };
}

/**
 * IndustryWorkflowDiagram
 * Realistic business-customer visual + editorial step flow (replaces flat boxes & abstract sculptures).
 */
export function IndustryWorkflowDiagram({
  industryId,
  industry = null,
  variant = 'full',
  dark = true,
  className = '',
}) {
  const flow = resolveIndustryFlow(industryId, industry);

  if (variant === 'compact') {
    return (
      <div className={`w-full pt-3 border-t border-white/15 ${className}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          {flow.stages.map((stage, idx) => (
            <React.Fragment key={stage.step}>
              <div className="flex items-center gap-2">
                <span
                  className="font-mono text-[11px] font-bold"
                  style={{ color: flow.accent }}
                >
                  {stage.step}
                </span>
                <span className="font-medium text-white">{stage.title}</span>
              </div>
              {idx < flow.stages.length - 1 && (
                <ArrowRight size={12} className="text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={flow.title}
      className={`w-full overflow-hidden rounded-xl border ${dark
          ? 'bg-[#07111F] border-white/15 text-white'
          : 'bg-[#F7F8F9] border-[#DCE2E8] text-[#0C1726]'
        } ${className}`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Realistic Business Scene Photograph */}
        <div className="lg:col-span-7 relative min-h-[240px] sm:min-h-[320px] bg-[#060E1F]">
          <img
            src={flow.image}
            alt={flow.imageAlt}
            width={1200}
            height={800}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#07111F]/90 via-[#07111F]/20 to-transparent"
          />
          <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6">
            <span
              className="inline-block text-[11px] font-mono uppercase tracking-[0.2em] font-semibold px-2.5 py-1 bg-[#07111F]/80 backdrop-blur-sm border border-white/15"
              style={{ color: flow.accent }}
            >
              Real-World Operations
            </span>
            <h2 className="mt-2 text-lg sm:text-xl font-serif font-semibold text-white">
              {flow.title}
            </h2>
          </div>
        </div>

        {/* Clean Editorial Step Flow (No Boxy Cards) */}
        <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className={`text-sm leading-relaxed ${dark ? 'text-slate-300' : 'text-[#627082]'}`}>
              {flow.subtitle}
            </p>

            <ol className="mt-6 divide-y divide-white/10">
              {flow.stages.map((stage) => (
                <li key={stage.step} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3.5">
                  <span
                    className="font-mono text-xs font-bold pt-0.5 shrink-0"
                    style={{ color: flow.accent }}
                  >
                    {stage.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm sm:text-base">{stage.title}</span>
                      <CheckCircle2
                        size={15}
                        className="shrink-0 opacity-80"
                        style={{ color: flow.accent }}
                        aria-hidden="true"
                      />
                    </div>
                    <p className={`text-xs mt-0.5 ${dark ? 'text-slate-400' : 'text-[#627082]'}`}>
                      {stage.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
