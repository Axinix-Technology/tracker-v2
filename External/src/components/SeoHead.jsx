import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { resolveRouteMeta, DEFAULT_OG_IMAGE, SITE_URL } from '../seo/routeMeta';
import { SOLUTIONS, INDUSTRIES, SERVICES, CATEGORIES } from '../api/data';

function upsertMeta(attrName, attrValue, content) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href) {
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertRouteJsonLd(graph) {
  const existing = document.head.querySelector('script[data-route-schema="true"]');
  if (!graph || graph.length === 0) {
    if (existing) existing.remove();
    return;
  }
  const script = existing || document.createElement('script');
  script.type = 'application/ld+json';
  script.setAttribute('data-route-schema', 'true');
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': graph,
  });
  if (!existing) {
    document.head.appendChild(script);
  }
}

function buildBreadcrumb(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

function buildRouteSchema(rawPathname, meta) {
  if (meta.noindex) return [];
  const cleanPath = (rawPathname || '/').replace(/\/+$/, '') || '/';
  if (cleanPath === '/') return [];

  const orgRef = { '@id': `${SITE_URL}/#organization` };
  const graph = [];

  if (cleanPath === '/UNIO') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'UNIO Platform', path: '/UNIO' }]));
    graph.push({
      '@type': 'SoftwareApplication',
      name: 'UNIO Business Operating Platform',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, Android, iOS',
      url: meta.canonicalUrl,
      description: meta.description,
      publisher: orgRef,
    });
    return graph;
  }

  if (cleanPath === '/about') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'About Us', path: '/about' }]));
    graph.push({
      '@type': 'AboutPage',
      name: meta.title,
      url: meta.canonicalUrl,
      description: meta.description,
      mainEntity: orgRef,
    });
    return graph;
  }

  if (cleanPath === '/contact') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'Contact', path: '/contact' }]));
    graph.push({
      '@type': 'ContactPage',
      name: meta.title,
      url: meta.canonicalUrl,
      description: meta.description,
      mainEntity: orgRef,
    });
    return graph;
  }

  if (cleanPath === '/solutions') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'Solutions', path: '/solutions' }]));
    graph.push({ '@type': 'CollectionPage', name: meta.title, url: meta.canonicalUrl, description: meta.description });
    return graph;
  }

  if (cleanPath.startsWith('/solutions/')) {
    const id = cleanPath.split('/')[2];
    const sol = SOLUTIONS.find((s) => s.id === id);
    if (sol) {
      graph.push(
        buildBreadcrumb([
          { name: 'Home', path: '/' },
          { name: 'Solutions', path: '/solutions' },
          { name: sol.title, path: `/solutions/${sol.id}` },
        ])
      );
      graph.push({
        '@type': 'SoftwareApplication',
        name: sol.title,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: meta.canonicalUrl,
        description: meta.description,
        publisher: orgRef,
      });
    }
    return graph;
  }

  if (cleanPath === '/industries') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'Industries', path: '/industries' }]));
    graph.push({ '@type': 'CollectionPage', name: meta.title, url: meta.canonicalUrl, description: meta.description });
    return graph;
  }

  if (cleanPath.startsWith('/industries/')) {
    const slug = cleanPath.split('/')[2];
    const ind = INDUSTRIES.find((i) => i.id === slug);
    if (ind) {
      graph.push(
        buildBreadcrumb([
          { name: 'Home', path: '/' },
          { name: 'Industries', path: '/industries' },
          { name: ind.name, path: `/industries/${ind.id}` },
        ])
      );
      graph.push({
        '@type': 'Service',
        name: `${ind.name} Software Solutions`,
        serviceType: ind.category || 'Enterprise Software',
        url: meta.canonicalUrl,
        description: meta.description,
        provider: orgRef,
      });
    }
    return graph;
  }

  if (cleanPath === '/services') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'Services', path: '/services' }]));
    graph.push({ '@type': 'CollectionPage', name: meta.title, url: meta.canonicalUrl, description: meta.description });
    return graph;
  }

  if (cleanPath.startsWith('/services/')) {
    const id = cleanPath.split('/')[2];
    const srv = SERVICES.find((s) => s.id === id);
    if (srv) {
      graph.push(
        buildBreadcrumb([
          { name: 'Home', path: '/' },
          { name: 'Services', path: '/services' },
          { name: srv.title, path: `/services/${srv.id}` },
        ])
      );
      graph.push({
        '@type': 'Service',
        name: srv.title,
        serviceType: srv.title,
        url: meta.canonicalUrl,
        description: meta.description,
        provider: orgRef,
      });
    }
    return graph;
  }

  if (cleanPath === '/products') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'Products', path: '/products' }]));
    graph.push({ '@type': 'CollectionPage', name: meta.title, url: meta.canonicalUrl, description: meta.description });
    return graph;
  }

  if (cleanPath.startsWith('/category/')) {
    const slug = cleanPath.split('/')[2];
    const cat = CATEGORIES.find((c) => c.slug === slug || c.id === slug);
    if (cat) {
      graph.push(
        buildBreadcrumb([
          { name: 'Home', path: '/' },
          { name: 'Products', path: '/products' },
          { name: cat.name, path: `/category/${cat.slug}` },
        ])
      );
      graph.push({ '@type': 'CollectionPage', name: cat.name, url: meta.canonicalUrl, description: meta.description });
    }
    return graph;
  }

  if (cleanPath === '/careers') {
    graph.push(buildBreadcrumb([{ name: 'Home', path: '/' }, { name: 'Careers', path: '/careers' }]));
    return graph;
  }

  if (cleanPath.startsWith('/help-policies/')) {
    const label = cleanPath.split('/')[2].replace(/-/g, ' ');
    graph.push(
      buildBreadcrumb([
        { name: 'Home', path: '/' },
        { name: label.replace(/\b\w/g, (c) => c.toUpperCase()), path: cleanPath },
      ])
    );
    return graph;
  }

  return graph;
}

export function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = resolveRouteMeta(pathname);
    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertMeta(
      'name',
      'robots',
      meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'
    );
    upsertCanonical(meta.canonicalUrl);

    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:site_name', 'AXINIX TECHNOLOGIES');
    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', meta.canonicalUrl);
    upsertMeta('property', 'og:image', DEFAULT_OG_IMAGE);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
    upsertMeta('name', 'twitter:image', DEFAULT_OG_IMAGE);

    upsertRouteJsonLd(buildRouteSchema(pathname, meta));
  }, [pathname]);

  return null;
}
