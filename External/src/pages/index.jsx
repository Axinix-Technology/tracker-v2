import React from 'react';
import {
  HeroDecisionsSection,
  ProblemCostSection,
  ProductsStackSection,
  SolutionFeaturesSection,
  HowItWorksSection,
  LandingFaqSection,
  FinalCtaSection,
} from '../components/home';
import { SlideUpSection } from '../components/motion';

export default function HomePage() {
  return (
    <div className="w-full bg-transparent text-[var(--ink-primary)]">
      {/* 1. Unified Monolithic Hero + Production Results Story */}
      <HeroDecisionsSection />

      {/* 2. Problem Statement & Real Cost (Pure Hairlines, Zero Cards) */}
      <SlideUpSection>
        <ProblemCostSection />
      </SlideUpSection>

      {/* 3. 2:6 Full-Viewport 3D Stacked Product Deck (Tap/Swipe to Peel) */}
      <SlideUpSection>
        <ProductsStackSection />
      </SlideUpSection>

      {/* 4. Solution Value: 6 Features + Benefits + Live Evidence (Zero Cards) */}
      <SlideUpSection>
        <SolutionFeaturesSection />
      </SlideUpSection>

      {/* 5. How It Works: 3 Clear Steps (Zero Cards) */}
      <SlideUpSection>
        <HowItWorksSection />
      </SlideUpSection>

      {/* 6. FAQs: Straight Answers Before Committing */}
      <SlideUpSection>
        <LandingFaqSection />
      </SlideUpSection>

      {/* 7. Final Benefit-Driven CTA (Followed by Footer) */}
      <SlideUpSection>
        <FinalCtaSection />
      </SlideUpSection>
    </div>
  );
}
