import React from 'react';
import { HeroOperationsSection, TestimonialsSection } from '../components/home';
import { AxinixExperience } from '../components/poc/AxinixExperience';

export default function HomePage() {
  return (
    <div className="w-full bg-[#061126]">
      <HeroOperationsSection />
      <AxinixExperience />
      <TestimonialsSection />
    </div>
  );
}
