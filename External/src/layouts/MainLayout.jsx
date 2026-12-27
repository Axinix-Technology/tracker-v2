import React, { useState, useEffect } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { ArrowUp, Calendar } from 'lucide-react';
import { AnnouncementBar } from '../components/AnnouncementBar';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ToastContainer } from '../components/ToastContainer';
import { PageTransition, PagePreloader } from '../components/motion';
import { SeoHead } from '../components/SeoHead';
import { LiquidShaderBackground } from '../components/LiquidShaderBackground';
import { OpeningIntroOverlay } from '../components/home/OpeningIntroOverlay';

export function MainLayout() {
  const [showTopBtn, setShowTopBtn] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setShowTopBtn(window.scrollY > 450);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isStoryHome = location.pathname === '/';

  if (isAdminRoute) {
    return (
      <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors relative selection:bg-gold/30 selection:text-gold-light">
        <SeoHead />
        <Outlet />
        <ToastContainer />
      </div>
    );
  }

  if (isStoryHome) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink-primary)] relative selection:bg-[var(--accent-primary)]/25 overflow-x-clip">
        <OpeningIntroOverlay />
        <SeoHead />
        <LiquidShaderBackground />
        <div className="relative z-10 flex flex-col min-h-screen w-full min-w-0 overflow-x-clip">
          <Navbar />
          <main className="flex-1 w-full min-w-0">
            <PageTransition>
              <Outlet />
            </PageTransition>
          </main>
          <Footer />
          <ToastContainer />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors relative selection:bg-gold/30 selection:text-gold-light overflow-x-clip">
      <SeoHead />
      <PagePreloader />
      <LiquidShaderBackground />

      <div className="relative z-10 flex flex-col min-h-screen w-full min-w-0 overflow-x-clip">
        <AnnouncementBar />
        <Navbar />

        <main className="flex-1 w-full min-w-0">
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>

        <Footer />
        <ToastContainer />
      </div>

      {/* Back to top button */}
      {showTopBtn && (
        <button
          onClick={scrollToTop}
          aria-label="Back to top"
          className="fixed right-5 bottom-6 z-30 w-10 h-10 rounded-full bg-gold hover:bg-gold-hover text-deep flex items-center justify-center shadow-xl transition-all hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <ArrowUp size={18} />
        </button>
      )}
    </div>
  );
}
