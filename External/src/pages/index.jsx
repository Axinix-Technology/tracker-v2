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

export default function HomePage() {
  return (
    <div className="w-full bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* 1. Unified Monolithic Hero + Production Results Story */}
      <HeroDecisionsSection />

      {/* 2. Problem Statement & Real Cost (Pure Hairlines, Zero Cards) */}
      <ProblemCostSection />

      {/* 3. 2:6 Full-Viewport 3D Stacked Product Deck (Tap/Swipe to Peel) */}
      <ProductsStackSection />

      {/* 4. Solution Value: 6 Features + Benefits + Live Evidence (Zero Cards) */}
      <SolutionFeaturesSection />

      {/* 5. How It Works: 3 Clear Steps (Zero Cards) */}
      <HowItWorksSection />

      {/* 6. FAQs: Straight Answers Before Committing */}
      <LandingFaqSection />

      {/* 7. Final Benefit-Driven CTA (Followed by Footer) */}
      <FinalCtaSection />
    </div>
  );
}
