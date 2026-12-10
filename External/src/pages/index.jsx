import React from 'react';
import {
  StoryProgressBar,
  HeroOperationsSection,
  FullScreenFlowSection,
  CapabilitiesShowcaseSection,
  FullScreenTrustSection,
  ClosingConversationSection,
} from '../components/home';

export default function HomePage() {
  return (
    <div className="w-full">
      <StoryProgressBar />
      {/* Stage 1 (Dark #061126 + /axinix-hero-stage.jpg) */}
      <HeroOperationsSection />
      {/* Stage 2 (Light #F8FAFC — Full-Screen Scattered vs. Shared Vector) */}
      <FullScreenFlowSection />
      {/* Stage 3 (Dark #061126 — Full-Screen Scroll-Driven Organizational Roadmap) */}
      <CapabilitiesShowcaseSection />
      {/* Stage 4 (Light #F8FAFC — Full-Screen Trust & Paths Vector) */}
      <FullScreenTrustSection />
      {/* Stage 5 (Dark #061126 Closing Band -> Footer) */}
      <ClosingConversationSection />
    </div>
  );
}
