import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PageBanner } from '../../components/PageBanner';
import { ContentSection } from '../../components/ContentSection';
import { Button } from '../../components/ui/Button';
import { ContactInquiryForm } from '../../components/ContactInquiryForm';

export default function ContactCreatePage() {
  const navigate = useNavigate();

  return (
    <div className="w-full">
      <PageBanner
        badge="Get in Touch"
        title="Let's Build Something Powerful Together"
        subtitle="Tell us about your organization and requirements. Our technology specialists will help design the right solution."
        breadcrumbs={[
          { label: 'Contact', to: '/contact' },
          { label: 'Request Proposal' },
        ]}
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate(-1)} className="gap-1.5">
            <ArrowLeft size={14} />
            <span>Back</span>
          </Button>
        }
      />

      <ContentSection containerClassName="max-w-6xl space-y-12">
        <ContactInquiryForm />

        <div className="border-t border-border/70 pt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-gold">
              01. Requirement Review
            </span>
            <h2 className="text-lg font-serif font-bold text-foreground">
              Workflow &amp; Scope Discovery
            </h2>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              Once you submit your inquiry, an AXINIX systems engineer reviews your industry vertical, branch count, hardware setup, and integration requirements before our first call.
            </p>
          </div>
          <div className="space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-gold">
              02. Live Product Demo
            </span>
            <h2 className="text-lg font-serif font-bold text-foreground">
              20-Minute Tailored Walkthrough
            </h2>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              We walk through live ERP, UNIO, or POS modules mapped to your exact daily operations—including billing speed, stock reconciliation, attendance, and GST reporting.
            </p>
          </div>
          <div className="space-y-2">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider text-gold">
              03. Rollout &amp; Proposal
            </span>
            <h2 className="text-lg font-serif font-bold text-foreground">
              Clear Timeline &amp; Architecture Plan
            </h2>
            <p className="text-xs sm:text-sm text-muted leading-relaxed">
              You receive a structured implementation schedule, data migration plan, and transparent pricing. Headquartered in Coimbatore, Tamil Nadu, supporting businesses with cloud software and custom engineering.
            </p>
          </div>
        </div>
      </ContentSection>
    </div>
  );
}
