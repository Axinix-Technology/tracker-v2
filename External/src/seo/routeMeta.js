import { SOLUTIONS, INDUSTRIES, SERVICES, CATEGORIES } from '../api/data';

export const SITE_URL = 'https://www.axinixtechnologies.com';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/axinix-brand-mark.jpg`;

const STATIC_ROUTE_META = {
  '/': {
    title: 'AXINIX TECHNOLOGIES — Enterprise ERP, POS, Cloud & Digital Solutions',
    description:
      'Powering every industry with intelligent ERP software, Workhub business operating platform, retail POS, custom web and mobile apps, and cloud engineering.',
  },
  '/about': {
    title: 'About Us | AXINIX TECHNOLOGIES',
    description:
      'Learn about AXINIX TECHNOLOGIES—our vision, engineering ethos, multi-tenant architecture standards, and enterprise technology partnerships.',
  },
  '/workhub': {
    title: 'Workhub Business Operating Platform | AXINIX TECHNOLOGIES',
    description:
      'Unify HRMS, attendance, payroll, tasks, tickets, CRM, billing, and assets in Workhub with physical database-per-tenant isolation.',
  },
  '/solutions': {
    title: 'Enterprise Software Solutions (ERP, CRM, POS, HRMS) | AXINIX TECHNOLOGIES',
    description:
      'Explore modular enterprise software suites including ERP, CRM, Retail POS, HRMS, Inventory, Accounting, School Management, and Business Intelligence.',
  },
  '/industries': {
    title: 'Industry Vertical Solutions | AXINIX TECHNOLOGIES',
    description:
      'Domain-tailored software for textile, jewellery, restaurant, education, retail, manufacturing, healthcare, logistics, and e-commerce businesses.',
  },
  '/services': {
    title: 'Technology & Digital Engineering Services | AXINIX TECHNOLOGIES',
    description:
      'Custom web development, e-commerce engineering, retail systems, mobile applications, digital marketing, and bespoke software consulting.',
  },
  '/products': {
    title: 'Enterprise Products & POS Hardware Catalog | AXINIX TECHNOLOGIES',
    description:
      'Commercial software suites, dual-screen retail POS terminals, thermal printers, barcode scanners, and managed cloud infrastructure packages.',
  },
  '/careers': {
    title: 'Careers & Engineering Openings | AXINIX TECHNOLOGIES',
    description:
      'Join AXINIX TECHNOLOGIES—open roles for full-stack engineers, cloud DevOps architects, UI/UX designers, and enterprise solutions consultants.',
  },
  '/contact': {
    title: 'Contact & Request a Proposal | AXINIX TECHNOLOGIES',
    description:
      'Schedule a technical consultation, request a Workhub or ERP demo, or contact the AXINIX TECHNOLOGIES team in Bengaluru and Chennai.',
  },
  '/contact/create': {
    title: 'Contact & Request a Proposal | AXINIX TECHNOLOGIES',
    description:
      'Submit your project requirements to receive an architectural review and quotation from AXINIX TECHNOLOGIES.',
    canonicalPath: '/contact',
  },
  '/help-policies/faq': {
    title: 'Frequently Asked Questions | AXINIX TECHNOLOGIES',
    description:
      'Answers on AXINIX ERP rollout timelines, offline POS support, security compliance, hardware compatibility, and license renewals.',
  },
  '/help-policies/privacy-policy': {
    title: 'Privacy & Data Governance Policy | AXINIX TECHNOLOGIES',
    description:
      'How AXINIX TECHNOLOGIES protects enterprise data, multi-tenant database isolation, encryption standards, and GDPR/DPDP compliance.',
  },
  '/help-policies/terms': {
    title: 'Terms of Service & Master Agreement | AXINIX TECHNOLOGIES',
    description:
      'Software licensing terms, seat governance, hardware warranty, SLA commitments, and GST invoicing policies for AXINIX TECHNOLOGIES.',
  },
  '/help-policies/cookie-policy': {
    title: 'Cookie & Local Storage Policy | AXINIX TECHNOLOGIES',
    description:
      'Transparent disclosure of essential session tokens and preference storage used by AXINIX TECHNOLOGIES web portals.',
  },
  '/help-policies/shipping-policy': {
    title: 'Hardware Shipping & Logistics Policy | AXINIX TECHNOLOGIES',
    description:
      'Dispatch timelines, insured enterprise freight logistics, and transit standards for AXINIX POS hardware orders.',
  },
  '/help-policies/return-policy': {
    title: 'Return & Refund Policy | AXINIX TECHNOLOGIES',
    description:
      '30-day software satisfaction guarantee and 14-day hardware return and RMA exchange criteria from AXINIX TECHNOLOGIES.',
  },
  '/help-policies/shipping': {
    title: 'Hardware Shipping & Logistics Policy | AXINIX TECHNOLOGIES',
    description: 'Dispatch timelines and insured freight logistics for AXINIX hardware orders.',
    canonicalPath: '/help-policies/shipping-policy',
  },
  '/help-policies/returns': {
    title: 'Return & Refund Policy | AXINIX TECHNOLOGIES',
    description: 'Hardware return and software guarantee guidelines from AXINIX TECHNOLOGIES.',
    canonicalPath: '/help-policies/return-policy',
  },
  '/help-policies/contact': {
    title: 'Contact & Support Desk | AXINIX TECHNOLOGIES',
    description: 'Reach the AXINIX TECHNOLOGIES support and enterprise inquiry desk.',
    canonicalPath: '/contact',
  },
  '/help-policies/contact/create': {
    title: 'Contact & Support Desk | AXINIX TECHNOLOGIES',
    description: 'Reach the AXINIX TECHNOLOGIES support and enterprise inquiry desk.',
    canonicalPath: '/contact',
  },
  '/home': {
    title: 'AXINIX TECHNOLOGIES — Redirecting',
    description: 'AXINIX TECHNOLOGIES home page.',
    canonicalPath: '/',
    noindex: true,
  },
  '/admin': {
    title: 'Admin Portal | AXINIX TECHNOLOGIES',
    description: 'Restricted website administration portal.',
    noindex: true,
  },
  '/admin/login': {
    title: 'Admin Sign In | AXINIX TECHNOLOGIES',
    description: 'Restricted website administration login.',
    noindex: true,
  },
  '/not-found': {
    title: 'Page Not Found (404) | AXINIX TECHNOLOGIES',
    description: 'The requested page could not be located on AXINIX TECHNOLOGIES.',
    noindex: true,
  },
};

export function resolveRouteMeta(rawPathname) {
  const cleanPath = (rawPathname || '/').replace(/\/+$/, '') || '/';

  if (STATIC_ROUTE_META[cleanPath]) {
    const entry = STATIC_ROUTE_META[cleanPath];
    return {
      ...entry,
      canonicalUrl: `${SITE_URL}${entry.canonicalPath || cleanPath}`,
      noindex: Boolean(entry.noindex),
    };
  }

  if (cleanPath.startsWith('/admin')) {
    return {
      title: 'Admin Portal | AXINIX TECHNOLOGIES',
      description: 'Restricted website administration portal.',
      canonicalUrl: `${SITE_URL}${cleanPath}`,
      noindex: true,
    };
  }

  if (cleanPath.startsWith('/solutions/')) {
    const id = cleanPath.split('/')[2];
    const sol = SOLUTIONS.find((s) => s.id === id);
    if (sol) {
      return {
        title: `${sol.title} — Enterprise Solution | AXINIX TECHNOLOGIES`,
        description: sol.description || sol.subtitle,
        canonicalUrl: `${SITE_URL}/solutions/${sol.id}`,
        noindex: false,
      };
    }
  }

  if (cleanPath.startsWith('/industries/')) {
    const slug = cleanPath.split('/')[2];
    const ind = INDUSTRIES.find((i) => i.id === slug);
    if (ind) {
      return {
        title: `${ind.name} Software Solutions | AXINIX TECHNOLOGIES`,
        description: ind.description || ind.subtitle,
        canonicalUrl: `${SITE_URL}/industries/${ind.id}`,
        noindex: false,
      };
    }
  }

  if (cleanPath.startsWith('/services/')) {
    const id = cleanPath.split('/')[2];
    const srv = SERVICES.find((s) => s.id === id);
    if (srv) {
      return {
        title: `${srv.title} Services | AXINIX TECHNOLOGIES`,
        description: srv.description || srv.subtitle,
        canonicalUrl: `${SITE_URL}/services/${srv.id}`,
        noindex: false,
      };
    }
  }

  if (cleanPath.startsWith('/category/')) {
    const slug = cleanPath.split('/')[2];
    const cat = CATEGORIES.find((c) => c.slug === slug || c.id === slug);
    if (cat) {
      return {
        title: `${cat.name} Products | AXINIX TECHNOLOGIES`,
        description: cat.description,
        canonicalUrl: `${SITE_URL}/category/${cat.slug}`,
        noindex: false,
      };
    }
  }

  return {
    title: 'Page Not Found (404) | AXINIX TECHNOLOGIES',
    description: 'The requested page could not be located on AXINIX TECHNOLOGIES.',
    canonicalUrl: `${SITE_URL}${cleanPath}`,
    noindex: true,
  };
}
