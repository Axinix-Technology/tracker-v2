import { SOLUTIONS, INDUSTRIES, SERVICES, CATEGORIES } from '../api/data';

export const SITE_URL = 'https://www.axinixtechnologies.com';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/axinix-brand-mark.jpg`;

function clampDescription(text, maxLen = 155) {
  if (!text) return '';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).replace(/[,.;:\-–—]+$/, '')}.`;
}

function formatTitle(prefix, brand = 'AXINIX', maxLen = 60) {
  const full = `${prefix} | ${brand}`;
  if (full.length <= maxLen) return full;
  const avail = maxLen - brand.length - 3;
  const trimmed = prefix.slice(0, avail).replace(/[\s,&\-–—]+$/, '');
  return `${trimmed} | ${brand}`;
}

const STATIC_ROUTE_META = {
  '/': {
    title: 'AXINIX TECHNOLOGIES — ERP, UNIO, POS & Cloud',
    description:
      'Powering growing businesses with intelligent ERP software, UNIO operations platform, retail POS, custom web and mobile apps, and cloud engineering.',
  },
  '/about': {
    title: 'About Us | AXINIX TECHNOLOGIES',
    description:
      'Learn about AXINIX TECHNOLOGIES—our Coimbatore headquarters, engineering ethos, multi-tenant architecture standards, and enterprise technology roadmap.',
  },
  '/UNIO': {
    title: 'UNIO Business Operating Platform | AXINIX',
    description:
      'Unify HRMS, attendance, payroll, tasks, tickets, CRM, billing, and assets in UNIO with physical database-per-tenant isolation.',
  },
  '/solutions': {
    title: 'Enterprise ERP, CRM, POS & HRMS Suites | AXINIX',
    description:
      'Explore modular enterprise software suites including ERP, CRM, Retail POS, HRMS, Inventory, Accounting, School Management, and Business Intelligence.',
  },
  '/industries': {
    title: 'Industry Vertical Software Solutions | AXINIX',
    description:
      'Domain-tailored software for textile, jewellery, restaurant, education, retail, manufacturing, healthcare, logistics, and e-commerce businesses.',
  },
  '/services': {
    title: 'Technology & Digital Engineering Services | AXINIX',
    description:
      'Custom web development, e-commerce engineering, retail systems, mobile applications, digital marketing, and bespoke software consulting.',
  },
  '/products': {
    title: 'Enterprise Software & POS Hardware Catalog | AXINIX',
    description:
      'Commercial software suites, dual-screen retail POS terminals, thermal printers, barcode scanners, and managed cloud infrastructure packages.',
  },
  '/careers': {
    title: 'Careers & Engineering Openings | AXINIX',
    description:
      'Join AXINIX TECHNOLOGIES—open roles for full-stack engineers, cloud DevOps architects, UI/UX designers, and enterprise solutions consultants.',
  },
  '/contact': {
    title: 'Contact & Request a Demo | AXINIX TECHNOLOGIES',
    description:
      'Schedule a technical consultation, request a UNIO or ERP demo, or contact AXINIX TECHNOLOGIES in Coimbatore, Tamil Nadu.',
  },
  '/contact/create': {
    title: 'Contact & Request a Demo | AXINIX TECHNOLOGIES',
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
    title: 'Privacy & Data Governance Policy | AXINIX',
    description:
      'How AXINIX TECHNOLOGIES protects enterprise data, multi-tenant database isolation, encryption standards, and GDPR/DPDP compliance.',
  },
  '/help-policies/terms': {
    title: 'Terms of Service & Master Agreement | AXINIX',
    description:
      'Software licensing terms, seat governance, hardware warranty, SLA commitments, and GST invoicing policies for AXINIX TECHNOLOGIES.',
  },
  '/help-policies/cookie-policy': {
    title: 'Cookie & Local Storage Policy | AXINIX',
    description:
      'Transparent disclosure of essential session tokens and preference storage used by AXINIX TECHNOLOGIES web portals.',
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
        title: formatTitle(`${sol.title} — Enterprise Solution`, 'AXINIX'),
        description: clampDescription(sol.description || sol.subtitle),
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
        title: formatTitle(`${ind.name} Software`, 'AXINIX'),
        description: clampDescription(ind.description || ind.subtitle),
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
        title: formatTitle(`${srv.title} Services`, 'AXINIX'),
        description: clampDescription(srv.description || srv.subtitle),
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
        title: formatTitle(`${cat.name} Products`, 'AXINIX'),
        description: clampDescription(cat.description),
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
