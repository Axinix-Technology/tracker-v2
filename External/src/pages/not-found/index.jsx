import React from 'react';
import { Link } from 'react-router-dom';
import { Home, Compass } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export default function NotFoundPage() {
  return (
    <section className="py-24 px-4 sm:px-6 lg:px-8 text-center max-w-xl mx-auto space-y-6">
      <div className="w-16 h-16 rounded-[4px] bg-[var(--surface-elevated)] text-[var(--accent-primary)] flex items-center justify-center mx-auto border border-[var(--rule-hairline)]">
        <Compass size={32} />
      </div>

      <div className="space-y-3">
        <span className="inline-block px-2.5 py-1 rounded-[4px] bg-[var(--surface-subtle)] border border-[var(--rule-hairline)] text-[var(--accent-primary)] font-mono text-[12px] leading-[16px] font-semibold uppercase tracking-[0.14em]">
          Error 404
        </span>
        <h1 className="text-[32px] leading-[36px] sm:text-[48px] sm:leading-[52px] font-bold text-[var(--ink-primary)] tracking-[-0.03em]">
          Page Not Found
        </h1>
        <p className="text-[16px] leading-[24px] text-[var(--ink-secondary)]">
          The page you requested does not exist or has been moved.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row justify-center gap-4 pt-2">
        <Link to="/">
          <Button variant="primary" size="lg" className="w-full sm:w-auto gap-2">
            <Home size={16} />
            <span>Return to Home</span>
          </Button>
        </Link>
        <Link to="/solutions">
          <Button variant="outline" size="lg" className="w-full sm:w-auto">
            Explore Solutions
          </Button>
        </Link>
      </div>
    </section>
  );
}
