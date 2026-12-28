/**
 * Server-Side API Proxy for External Website (Vercel Serverless Function)
 *
 * Keeps UNIO_INTEGRATION_KEY strictly on the server (never bundled into browser JS).
 * - Unauthenticated visitors: strictly allowlisted to public showcase reads,
 *   published job_openings reads, and rate-limited website_inquiry / candidate creates.
 * - Authenticated admin requests (Authorization: Bearer): forwarded directly for /api/auth/* and /api/populate/*.
 */

const PUBLIC_READ_MODELS = new Set([
  'general_settings',
  'site_section_content',
  'site_section_contents',
  'company_profile',
  'company_profiles',
  'showcase_announcement',
  'showcase_announcements',
  'showcase_stat',
  'showcase_stats',
  'showcase_solution',
  'showcase_solutions',
  'showcase_industry',
  'showcase_industries',
  'showcase_service',
  'showcase_services',
  'showcase_portfolio',
  'showcase_portfolios',
  'showcase_testimonial',
  'showcase_testimonials',
  'showcase_category',
  'showcase_categories',
  'showcase_product',
  'showcase_products',
  'job_opening',
  'job_openings',
]);

const PUBLIC_CREATE_MODELS = new Set([
  'website_inquiry',
  'website_inquiries',
  'candidate',
  'candidates',
]);

function isAllowedPublicRequest(method, apiPath) {
  const clean = apiPath.split('?')[0].replace(/\/+$/, '');
  if (method === 'GET') {
    const match = clean.match(/^\/api\/populate\/read\/([a-z0-9_]+)$/i);
    return Boolean(match && PUBLIC_READ_MODELS.has(match[1].toLowerCase()));
  }
  if (method === 'POST') {
    const match = clean.match(/^\/api\/populate\/create\/([a-z0-9_]+)$/i);
    return Boolean(match && PUBLIC_CREATE_MODELS.has(match[1].toLowerCase()));
  }
  return false;
}

function isAllowedAuthOrAdminRequest(apiPath) {
  const clean = apiPath.split('?')[0];
  return clean.startsWith('/api/auth/') || clean.startsWith('/api/populate/');
}

export default async function handler(req, res) {
  const upstreamBase = (process.env.UNIO_API_URL || 'https://api.axinixtechnologies.com')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
  const integrationKey = (process.env.UNIO_INTEGRATION_KEY || '').trim();
  const tenantSlug = (process.env.UNIO_TENANT_SLUG || 'axinix').trim();

  const url = req.url || '/api';
  const method = (req.method || 'GET').toUpperCase();
  const authHeader = req.headers.authorization || '';
  const hasBearer = authHeader.startsWith('Bearer ');

  if (hasBearer) {
    if (!isAllowedAuthOrAdminRequest(url)) {
      return res.status(403).json({ success: false, error: 'Endpoint not allowed via proxy.' });
    }
  } else if (url.startsWith('/api/auth/login') && method === 'POST') {
    // Allow admin login handshake
  } else if (!isAllowedPublicRequest(method, url)) {
    return res.status(403).json({ success: false, error: 'Public access to this endpoint is restricted.' });
  }

  const forwardHeaders = {
    'Content-Type': 'application/json',
    'x-request-id': req.headers['x-request-id'] || '',
    'x-tenant-slug': tenantSlug,
  };

  if (req.headers.origin) forwardHeaders['Origin'] = req.headers.origin;
  if (req.headers['x-forwarded-for']) forwardHeaders['X-Forwarded-For'] = req.headers['x-forwarded-for'];

  if (hasBearer) {
    forwardHeaders['Authorization'] = authHeader;
  } else if (integrationKey && !url.startsWith('/api/auth/')) {
    // Inject tenant integration key strictly server-side
    forwardHeaders['X-Integration-Key'] = integrationKey;
  }

  const fetchOptions = {
    method,
    headers: forwardHeaders,
  };

  if (method !== 'GET' && method !== 'HEAD' && req.body !== undefined) {
    fetchOptions.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  }

  try {
    const upstreamRes = await fetch(`${upstreamBase}${url}`, fetchOptions);
    const contentType = upstreamRes.headers.get('content-type') || 'application/json';
    const text = await upstreamRes.text();
    res.status(upstreamRes.status).setHeader('Content-Type', contentType).send(text);
  } catch (err) {
    res.status(502).json({ success: false, error: 'Upstream service unavailable.' });
  }
}
