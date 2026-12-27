import React, { useEffect } from 'react';
import {
  HeroDecisionsSection,
  FinancialClaritySection,
  ProblemCostSection,
  // ProductsStackSection,
  MoreBuildingSection,
  TextileCaseStudySection,
  LandingFaqSection,
  FinalCtaSection,
} from '../components/home';

export default function HomePage() {
  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, []);

  return (
    <div className="w-full bg-transparent text-[var(--ink-primary)]">
      {/* 1 & 2. Sticky Hero + Full-Screen Problem Stacked Reveal (Hero stops once Problem fills screen) */}
      <div className="relative">
        <HeroDecisionsSection />
        <ProblemCostSection />
      </div>

      {/* 3. Second: Solutions We Provide (Counter Stock Visibility & Spend vs. Profit) */}
      <FinancialClaritySection />

      {/* 4. More of what we're building (Commented out ProductsStackSection per request) */}
      {/* <ProductsStackSection /> */}
      <MoreBuildingSection />

      {/* 5. Case study: What we're building with a textiles retailer */}
      <TextileCaseStudySection />

      {/* 6. FAQs: Straight Answers Before Committing */}
      <LandingFaqSection />

      {/* 7. Final Benefit-Driven CTA (Followed by Footer) */}
      <FinalCtaSection />
    </div>
  );
}
