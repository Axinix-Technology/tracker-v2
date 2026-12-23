import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { TestimonialSlider } from '../TestimonialSlider';
import { TESTIMONIALS } from '../../api/data';

/**
 * TestimonialsSection
 * Honest early-company proof & onboarding invitation aligned to the photo-sampled palette.
 * Zero fabricated testimonials, zero AI badges, zero extra glass blur, one primary CTA button.
 */
export function TestimonialsSection({ testimonials = TESTIMONIALS }) {
  const hasTestimonials = Array.isArray(testimonials) && testimonials.length > 0;

  return (
    <section
      id="record"
      aria-labelledby="testimonials-heading"
      className="relative z-10 w-full bg-[#0F1923] text-[#F3EFEA] border-t border-[#D29771]/20 py-16 sm:py-20 px-6 sm:px-10 lg:px-14"
    >
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#D29771]">
            PRODUCTION RECORD · 01 LIVE DEPLOYMENT
          </p>
          <h2
            id="testimonials-heading"
            className="font-serif font-medium text-balance tracking-[-0.02em] leading-[1.12] text-2xl sm:text-4xl text-[#F3EFEA]"
          >
            One live customer today. Built directly with the engineers who support&nbsp;you.
          </h2>
          <p className="text-pretty text-[14.5px] sm:text-[15.5px] text-[#F3EFEA]/74 max-w-[60ch] leading-[1.6]">
            Our first textile ERP and e-commerce deployment runs daily store billing, stock, and online orders in production. Because our core team handles setup and data migration personally, we take on two new business deployments each&nbsp;month.
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-col lg:items-end gap-3.5">
          {hasTestimonials ? (
            <TestimonialSlider
              testimonials={testimonials}
              darkSurface
              className="w-full bg-[#14212E] border-[#D29771]/25 text-[#F3EFEA] shadow-xl backdrop-blur-none"
            />
          ) : (
            <div className="w-full lg:max-w-md rounded-md border border-[#D29771]/25 bg-[#14212E] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#D29771]/15 pb-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#D29771]">
                  MONTHLY CAPACITY
                </span>
                <span className="font-mono text-[11.5px] font-semibold text-[#F3EFEA]">
                  2 SPOTS LEFT
                </span>
              </div>
              <p className="text-pretty text-[13.5px] text-[#F3EFEA]/78 leading-[1.55]">
                Walk through a live Workhub or ERP environment in 20 minutes and see how it fits your current&nbsp;workflow.
              </p>
              <div>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-sm bg-[#D29771] hover:bg-[#DFAA87] active:scale-[0.98] text-[#091017] text-[13px] font-semibold tracking-wide transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F3EFEA]"
                >
                  <span>Book a 20-minute demo</span>
                  <ArrowUpRight size={15} strokeWidth={2.2} />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default TestimonialsSection;
