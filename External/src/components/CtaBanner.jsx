import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { cn } from '../utils/cn';
import { ScrollReveal } from './motion';

export function CtaBanner({
  badge = 'Start Your Transformation',
  title = 'Ready to Deploy Your Modular Business Platform?',
  subtitle = 'Discuss your specific industry workflows with our enterprise software architects.',
  primaryAction,
  secondaryAction,
  primaryText,
  primaryTo,
  secondaryText,
  secondaryTo,
  className = '',
}) {
  const pText = primaryAction?.label || primaryText || 'Contact Our Specialists';
  const pTo = primaryAction?.to || primaryTo || '/contact';
  const sText = secondaryAction?.label || secondaryText || 'Explore Solutions';
  const sTo = secondaryAction?.to || secondaryTo || '/solutions';

  return (
    <section
      className={cn(
        'py-12 sm:py-16 px-4 sm:px-6 lg:px-8 text-center border-t border-b border-[var(--rule-hairline)] w-full bg-transparent text-[var(--ink-primary)]',
        className
      )}
    >
      <ScrollReveal direction="pop" className="max-w-4xl mx-auto space-y-4">
        {badge && (
          <div className="inline-block">
            <Badge variant="gold" size="sm">
              {badge}
            </Badge>
          </div>
        )}
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[var(--ink-primary)] tracking-[-0.025em]">
          {title}
        </h2>
        <p className="text-base sm:text-lg text-[var(--ink-secondary)] max-w-2xl mx-auto leading-relaxed">
          {subtitle}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
          <Link to={pTo}>
            <Button variant="primary" size="lg">
              {pText} <ArrowRight size={18} />
            </Button>
          </Link>
          <Link to={sTo}>
            <Button variant="outline" size="lg">
              {sText}
            </Button>
          </Link>
        </div>
      </ScrollReveal>
    </section>
  );
}
