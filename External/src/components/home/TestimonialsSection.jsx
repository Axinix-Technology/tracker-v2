import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MessageSquareQuote } from 'lucide-react';
import { TestimonialSlider } from '../TestimonialSlider';
import { TESTIMONIALS } from '../../api/data';

/**
 * TestimonialsSection
 * Placed cleanly below the 5-act 3D experience and above the Footer.
 * Renders verified TESTIMONIALS from src/api/data.js (or optional prop) when present,
 * and a clean updatable placeholder state when empty (zero fabricated testimonials).
 */
export function TestimonialsSection({ testimonials = TESTIMONIALS }) {
  const hasTestimonials = Array.isArray(testimonials) && testimonials.length > 0;

  return (
    <section
      aria-labelledby="testimonials-heading"
      className="relative z-10 w-full bg-[#061126] text-white border-t border-white/10 py-20 px-5 sm:px-10"
    >
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-10">
          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#1CC7F4] font-semibold">
            Client Perspectives
          </p>
          <h2
            id="testimonials-heading"
            className="mt-2 font-serif text-2xl sm:text-4xl font-semibold tracking-tight text-white"
          >
            Client Stories &amp; Testimonials
          </h2>
        </div>

        {hasTestimonials ? (
          <TestimonialSlider
            testimonials={testimonials}
            darkSurface
            className="bg-[#0A1938]/90 border-white/12 text-white shadow-2xl"
          />
        ) : (
          <div className="max-w-3xl mx-auto rounded-2xl border border-white/12 bg-[#0A1938]/70 px-6 py-10 sm:px-10 text-center">
            <div className="mx-auto w-10 h-10 rounded-full border border-[#1CC7F4]/30 bg-[#1CC7F4]/10 text-[#1CC7F4] flex items-center justify-center mb-4">
              <MessageSquareQuote size={18} />
            </div>
            <p className="text-sm sm:text-base text-slate-200 max-w-xl mx-auto leading-relaxed">
              Verified client stories and feedback will be published here as customer engagements go live.
            </p>
            <div className="mt-6 flex justify-center">
              <Link
                to="/contact"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1CC7F4]"
              >
                <span>Start a Conversation</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default TestimonialsSection;
