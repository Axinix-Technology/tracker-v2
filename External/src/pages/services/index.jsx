import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SERVICES } from '../../api/data';
import { PageBanner } from '../../components/PageBanner';
import { ContentSection } from '../../components/ContentSection';
import { SearchFilterBar } from '../../components/SearchFilterBar';
import { EmptyState } from '../../components/EmptyState';
import { CtaBanner } from '../../components/CtaBanner';

export default function ServicesPage() {
  const [search, setSearch] = useState('');

  const filteredServices = SERVICES.filter((s) => {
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
        title="From Digital Presence to Digital Growth"
        subtitle="Full-spectrum digital engineering and strategic marketing solutions built to deliver measurable revenue impact and brand distinction."
        breadcrumbs={[{ label: 'Services' }]}
        badge="Digital Capabilities"
      />

      <ContentSection>
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search services or capabilities..."
          count={filteredServices.length}
          countLabel="capabilities"
        />

        {filteredServices.length > 0 ? (
          <div className="border-t border-b border-[var(--rule-hairline)] divide-y divide-[var(--rule-hairline)]">
            {filteredServices.map((srv, idx) => (
              <Link
                key={srv.id}
                to={`/services/${srv.id}`}
                className="group block py-6 px-2 sm:px-4 hover:bg-[var(--surface-elevated)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
                  <div className="lg:col-span-2 font-mono text-xs tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                    {String(idx + 1).padStart(2, '0')} // SERVICE
                  </div>

                  <div className="lg:col-span-4 space-y-1">
                    <h2 className="text-lg sm:text-xl font-bold text-[var(--ink-primary)] group-hover:text-[var(--accent-primary)] transition-colors">
                      {srv.title}
                    </h2>
                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {srv.subtitle}
                    </p>
                  </div>

                  <ul className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[var(--ink-secondary)] font-mono">
                    {(srv.features || []).slice(0, 4).map((feat) => (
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
            title={`No services match "${search}"`}
            onReset={() => setSearch('')}
          />
        )}
      </ContentSection>

      <CtaBanner
        badge="Bespoke Engineering"
        title="Have a Special Project Requirement?"
        subtitle="Our engineering team develops bespoke software applications, API pipelines, and custom enterprise tools."
        primaryAction={{ label: 'Request a Technical Proposal', to: '/contact?subject=Technical%20Proposal' }}
        secondaryAction={{ label: 'Book Technical Consultation', to: '/contact?subject=Technical%20Consultation' }}
      />
    </div>
  );
}
