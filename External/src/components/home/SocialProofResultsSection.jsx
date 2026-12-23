import React from 'react';
import { SOCIAL_PROOF_RESULTS } from '../../data/homepageData';

export function SocialProofResultsSection() {
  return (
    <section
      id="proof"
      aria-labelledby="proof-results-heading"
      className="w-full bg-[#0C151E] text-[#F3EFEA] border-t border-[#D29771]/18 py-16 sm:py-24 px-6 sm:px-10 lg:px-14"
    >
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left Column: Real Production Environment Visual + Connected Transaction Trace */}
        <div className="lg:col-span-6 space-y-3">
          <div className="rounded-md overflow-hidden border border-[#D29771]/25 bg-[#14212E]">
            <div className="aspect-[16/10] w-full overflow-hidden bg-[#091017]">
              <img
                src={SOCIAL_PROOF_RESULTS.image}
                alt="Retail counter POS terminal and garment shelves running unified stock and billing"
                loading="lazy"
                className="w-full h-full object-cover object-center"
              />
            </div>

            {/* Live Connected Pipeline Trace Below Photo */}
            <div className="p-4 bg-[#0F1923] border-t border-[#D29771]/18 space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
                {[
                  { stage: '1. Counter Scan', state: 'SKU-408 billed' },
                  { stage: '2. Stock Ledger', state: '−1 unit committed' },
                  { stage: '3. Web Store', state: 'Qty synced live' },
                  { stage: '4. GST Journal', state: 'Invoice posted' },
                ].map((node) => (
                  <div
                    key={node.stage}
                    className="rounded-xs bg-[#14212E] border border-[#D29771]/20 px-2.5 py-2"
                  >
                    <div className="font-medium text-[#D29771]">{node.stage}</div>
                    <div className="text-[11px] text-[#F3EFEA]/72 mt-0.5">{node.state}</div>
                  </div>
                ))}
              </div>
              <p className="text-pretty text-[12px] text-[#F3EFEA]/58 leading-[1.45]">
                {SOCIAL_PROOF_RESULTS.imageCaption}
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: What Changed in Production (Outcomes Ledger) */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <h2
              id="proof-results-heading"
              className="font-serif font-medium text-balance tracking-[-0.02em] leading-[1.1] text-[clamp(1.75rem,2.9vw,2.6rem)] text-[#F3EFEA]"
            >
              {SOCIAL_PROOF_RESULTS.heading}
            </h2>
            <p className="text-pretty text-[15px] leading-[1.6] text-[#F3EFEA]/74 max-w-[58ch]">
              {SOCIAL_PROOF_RESULTS.summary}
            </p>
          </div>

          <div className="divide-y divide-[#D29771]/18 border-y border-[#D29771]/20">
            {SOCIAL_PROOF_RESULTS.outcomes.map((item) => (
              <div
                key={item.metric}
                className="py-4 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-5 items-baseline"
              >
                <div className="sm:col-span-4 font-mono text-xl font-semibold tabular-nums text-[#D29771]">
                  {item.metric}
                </div>
                <div className="sm:col-span-8 space-y-1">
                  <p className="text-[12.5px] text-[#F3EFEA]/48 line-through decoration-[#D29771]/45">
                    {item.before}
                  </p>
                  <p className="text-pretty text-[14.5px] leading-[1.52] text-[#F3EFEA]/90 font-medium">
                    {item.after}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
