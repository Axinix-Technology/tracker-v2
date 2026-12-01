import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { PageBanner } from '../../components/PageBanner';
import { ContentSection } from '../../components/ContentSection';
import { CategoryShowcase } from '../../components/CategoryShowcase';
import { EmptyState } from '../../components/EmptyState';
import { Button } from '../../components/ui/Button';
import { CtaBanner } from '../../components/CtaBanner';
import { CATEGORIES } from '../../api/data';

export default function CategoryDetailPage() {
  const { slug } = useParams();

  const currentCategory = CATEGORIES.find((c) => c.slug === slug || c.id === slug);

  if (!currentCategory) {
    return (
      <ContentSection containerClassName="max-w-xl text-center py-20">
        <EmptyState
          title="Category Not Located"
          description={`The product category "${slug}" does not exist in our catalog.`}
          action={
            <Link to="/products">
              <Button variant="gold" size="md">
                ← Return to Products
              </Button>
            </Link>
          }
        />
      </ContentSection>
    );
  }

  return (
    <div className="w-full">
      <PageBanner
        title={currentCategory.name}
        subtitle={currentCategory.description}
        breadcrumbs={[
          { label: 'Products', to: '/products' },
          { label: 'Categories' },
          { label: currentCategory.name },
        ]}
        badge={currentCategory.badge || 'Product Category'}
      />

      <ContentSection>
        <CategoryShowcase activeCategorySlug={currentCategory.slug} />
      </ContentSection>

      <CtaBanner
        badge="Enterprise Procurement"
        title="Looking for Bulk Hardware Scanners or Multi-Tenant ERP?"
        subtitle="We support direct government GeM purchasing, corporate POs, and turnkey on-premise deployments."
        primaryAction={{ label: 'Contact Corporate Desk', to: '/contact?subject=Bulk%20Procurement' }}
        secondaryAction={{ label: 'Schedule Product Demo', to: '/contact?subject=Product%20Demo' }}
      />
    </div>
  );
}
