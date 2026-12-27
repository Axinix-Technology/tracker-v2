import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { FINAL_FENCE_CTA } from '../../data/homepageData';
import {
  validateRequired,
  validateEmail,
  validatePhone,
} from '../../utils/validators';

export function FinalCtaSection() {
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const nextErrors = {};
    const nameErr = validateRequired(formData.name, 'Name');
    if (nameErr) nextErrors.name = nameErr;
    const companyErr = validateRequired(formData.company, 'Company name');
    if (companyErr) nextErrors.company = companyErr;
    const phoneErr = validatePhone(formData.phone);
    if (phoneErr) nextErrors.phone = phoneErr;
    const emailErr = validateEmail(formData.email);
    if (emailErr) nextErrors.email = emailErr;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiClient.populateCreate('website_inquiry', {
        full_name: formData.name.trim(),
        company: formData.company.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        service_needed: 'Demo & Consultation',
        source_website: typeof window !== 'undefined' ? window.location.origin : '',
        message: 'Callback & demo request submitted from homepage.',
      });
      setSubmitted({
        name: formData.name.trim(),
        company: formData.company.trim(),
        referenceId: response?.requestId || `INQ-${Date.now().toString().slice(-6)}`,
      });
      setFormData({ name: '', company: '', phone: '', email: '' });
    } catch (err) {
      setSubmitError(
        err?.message || 'Unable to submit your request right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="cta"
      aria-labelledby="final-cta-heading"
      className="relative z-20 w-full min-h-[100svh] flex flex-col justify-center bg-transparent text-[var(--ink-primary)] py-20 sm:py-28 px-6 sm:px-10 lg:px-12"
    >
      <div className="w-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-6 space-y-4">
          <h2
            id="final-cta-heading"
            style={{
              fontFamily: "'Inter', system-ui, sans-serif",
              fontWeight: 600,
              lineHeight: 1.05,
              letterSpacing: '-0.03em',
            }}
            className="text-balance text-[clamp(2.2rem,3.8vw,3.45rem)] text-[var(--ink-primary)]"
          >
            {FINAL_FENCE_CTA.heading}
          </h2>
          <p className="text-pretty text-[16px] leading-[1.6] text-[var(--ink-secondary)] max-w-[54ch]">
            {FINAL_FENCE_CTA.subcopy}
          </p>
        </div>

        {/* Inline Same-Page Contact Form — Saves directly to Axinix Tenant CRM */}
        <div className="lg:col-span-6">
          <div className="rounded-none bg-[var(--surface-elevated)] border border-[var(--rule-hairline)] p-6 sm:p-8">
            {submitted ? (
              <div className="space-y-4 py-4">
                <div className="inline-flex items-center gap-2 text-[var(--accent-script)] font-semibold text-base">
                  <CheckCircle2 size={20} />
                  <span>Request saved ({submitted.referenceId})</span>
                </div>
                <p className="text-[15px] leading-[1.6] text-[var(--ink-primary)]">
                  Thank you, <strong>{submitted.name}</strong> ({submitted.company}). Your details have been recorded in our CRM and our team will contact you shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(null)}
                  className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[4px] border border-[var(--rule-hairline)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
                >
                  Submit another request
                </button>
              </div>
            ) : (
              <form noValidate onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--rule-hairline)]">
                  <h3 className="text-lg font-semibold text-[var(--ink-primary)]">
                    Book a demo
                  </h3>
                  <span className="text-[11px] font-mono text-[var(--ink-tertiary)]">
                    * Required
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="cta-name" className="block text-xs font-semibold text-[var(--ink-primary)]">
                      Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="cta-name"
                      name="name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="Enter your name"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[var(--surface-canvas)] border border-[var(--rule-hairline)] text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    {errors.name && (
                      <p role="alert" className="text-xs text-red-500">{errors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cta-company" className="block text-xs font-semibold text-[var(--ink-primary)]">
                      Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="cta-company"
                      name="company"
                      type="text"
                      required
                      value={formData.company}
                      onChange={handleChange}
                      placeholder="Enter company name"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[var(--surface-canvas)] border border-[var(--rule-hairline)] text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    {errors.company && (
                      <p role="alert" className="text-xs text-red-500">{errors.company}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cta-phone" className="block text-xs font-semibold text-[var(--ink-primary)]">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="cta-phone"
                      name="phone"
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={handleChange}
                      placeholder="Enter phone number"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[var(--surface-canvas)] border border-[var(--rule-hairline)] text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    {errors.phone && (
                      <p role="alert" className="text-xs text-red-500">{errors.phone}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="cta-email" className="block text-xs font-semibold text-[var(--ink-primary)]">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="cta-email"
                      name="email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="Enter email address"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-[4px] bg-[var(--surface-canvas)] border border-[var(--rule-hairline)] text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-tertiary)] focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                    {errors.email && (
                      <p role="alert" className="text-xs text-red-500">{errors.email}</p>
                    )}
                  </div>
                </div>

                {submitError && (
                  <p role="alert" className="text-xs font-medium text-red-500">
                    {submitError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-[4px] bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-contrast-ink)] text-[14px] font-semibold tracking-wide transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Request Demo'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
