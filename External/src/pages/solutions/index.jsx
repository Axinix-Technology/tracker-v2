import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SOLUTIONS } from '../../api/data';
import { PageBanner } from '../../components/PageBanner';
import { ContentSection } from '../../components/ContentSection';
import { SearchFilterBar } from '../../components/SearchFilterBar';
import { EmptyState } from '../../components/EmptyState';
import { CtaBanner } from '../../components/CtaBanner';

export default function SolutionsPage() {
  const [search, setSearch] = useState('');

  const filteredSolutions = SOLUTIONS.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return (
      s.title.toLowerCase().includes(q) ||
      s.subtitle.toLowerCase().includes(q) ||
      s.features.some((f) => f.toLowerCase().includes(q))
    );
  });

  return (
    <div className="w-full">
      <PageBanner
        title="Everything Your Business Needs. All in One Place."
        subtitle="Intelligent enterprise software engineered to simplify multi-branch operations, eliminate manual reconciliation, and drive sustainable growth."
        breadcrumbs={[{ label: 'Solutions' }]}
        badge="Enterprise Suites"
      />

      <ContentSection>
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by solution name, feature, or keyword..."
          count={filteredSolutions.length}
          countLabel="enterprise solutions"
        />

        {filteredSolutions.length > 0 ? (
          <div className="border-t border-b border-[var(--rule-hairline)] divide-y divide-[var(--rule-hairline)]">
            {filteredSolutions.map((sol, idx) => (
              <Link
                key={sol.id}
                to={`/solutions/${sol.id}`}
                className="group block py-6 px-2 sm:px-4 hover:bg-[var(--surface-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
                  <div className="lg:col-span-2 font-mono text-xs tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                    {String(idx + 1).padStart(2, '0')} // {sol.tag || 'SUITE'}
                  </div>

                  <div className="lg:col-span-4 space-y-1">
                    <h2 className="text-lg sm:text-xl font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                      {sol.title}
                    </h2>
                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {sol.subtitle}
                    </p>
                  </div>

                  <ul className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[var(--ink-secondary)] font-mono">
                    {(sol.features || []).slice(0, 4).map((feat) => (
                      <li key={feat} className="truncate">
                        — {feat}
                      </li>
                    ))}
                  </ul>

                  <div className="lg:col-span-1 flex lg:justify-end items-center">
                    <span className="inline-flex items-center gap-1 font-mono text-xs uppercase text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)]">
                      Open <ArrowRight size={14} aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            title={`No enterprise solutions match "${search}"`}
            onReset={() => setSearch('')}
          />
        )}
      </ContentSection>

      <CtaBanner
        badge="Custom Architecture"
        title="Need a Custom Solution for Your Company?"
        subtitle="We configure and develop tailored business systems matching your exact operational rules."
        primaryAction={{ label: 'Schedule a Personalized Walkthrough', to: '/contact?subject=Solutions%20Walkthrough' }}
        secondaryAction={{ label: 'Request Corporate Quote', to: '/contact?subject=Corporate%20Quote' }}
      />
    </div>
  );
}
