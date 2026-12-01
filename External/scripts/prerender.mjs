/**
 * Post-build Static Prerenderer for External Marketing Website (www.axinixtechnologies.com)
 *
 * Uses headless Chrome/Edge via CDP (zero extra npm runtime dependencies) to render
 * every canonical route from public/sitemap.xml plus /404 into static HTML files in dist/,
 * ensuring search engines and no-JS clients receive full H1/body content, unique <title>,
 * <meta name="description">, <link rel="canonical">, OG/Twitter cards, and JSON-LD.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SITEMAP_PATH = path.join(ROOT_DIR, 'public', 'sitemap.xml');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

function findBrowserBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getRoutesFromSitemap() {
  const xml = fs.readFileSync(SITEMAP_PATH, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
    const u = new URL(m[1].trim());
    return u.pathname;
  });
  return [...new Set([...locs, '/not-found'])];
}

function startStaticServer(templateHtml) {
  const server = http.createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    let filePath = path.join(DIST_DIR, reqPath === '/' ? 'index.html' : reqPath);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const ext = path.extname(reqPath);
      if (ext && MIME_TYPES[ext]) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(templateHtml);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const reqId = ++id;
      pending.set(reqId, { resolve, reject });
      ws.send(JSON.stringify({ id: reqId, method, params }));
    });
  return { ws, send };
}

async function main() {
  const browserBin = findBrowserBinary();
  if (!browserBin) {
    throw new Error('Prerender failed: no Chrome/Chromium/Edge binary found. Set CHROME_PATH.');
  }

  const templatePath = path.join(DIST_DIR, 'index.html');
  const templateHtml = fs.readFileSync(templatePath, 'utf8');
  const routes = getRoutesFromSitemap();
  const server = await startStaticServer(templateHtml);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'axinix-prerender-'));
  const chrome = spawn(
    browserBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  let wsEndpoint = null;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools WS')), 15000);
    chrome.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      const match = text.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        wsEndpoint = match[1];
        clearTimeout(timer);
        resolve();
      }
    });
    chrome.on('exit', (code) => {
      clearTimeout(timer);
      if (!wsEndpoint) reject(new Error(`Chrome exited early with code ${code}`));
    });
  });

  const cdpUrlBase = wsEndpoint.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '');
  const targets = await (await fetch(`${cdpUrlBase}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const { ws, send } = await createCdpClient(pageTarget.webSocketDebuggerUrl);
  await send('Page.enable');
  await send('Runtime.enable');

  // Block external network requests during prerender so Google Fonts / APIs never stall build
  await send('Network.enable');
  await send('Network.setBlockedURLs', {
    urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*', '*/api/*'],
  });

  let renderedCount = 0;
  try {
    for (const route of routes) {
      await send('Page.navigate', { url: `${baseUrl}${route}` });
      // Wait for React root + H1 hydration
      for (let i = 0; i < 40; i++) {
        const res = await send('Runtime.evaluate', {
          expression: `Boolean(document.querySelector('#root h1') && document.head.querySelector('link[rel="canonical"]')?.href?.includes('axinixtechnologies.com'))`,
          returnByValue: true,
        });
        if (res?.result?.value) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      // Give motion/react a moment and force final visible opacity for static no-JS snapshot
      await new Promise((r) => setTimeout(r, 150));
      const { result } = await send('Runtime.evaluate', {
        expression: `(() => {
          document.querySelectorAll('#root [style]').forEach(el => {
            if (el.style.opacity === '0') el.style.opacity = '1';
            if (el.style.transform && el.style.transform !== 'none') el.style.transform = 'none';
          });
          // Deduplicate any duplicate meta tags and serialize full document
          return '<!DOCTYPE html>\\n' + document.documentElement.outerHTML;
        })()`,
        returnByValue: true,
      });

      const html = result?.value;
      if (!html || !html.includes('<h1')) {
        throw new Error(`Prerender verification failed for route ${route}: missing <h1>`);
      }

      if (route === '/') {
        fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html, 'utf8');
      } else if (route === '/not-found') {
        fs.writeFileSync(path.join(DIST_DIR, '404.html'), html, 'utf8');
      } else {
        const cleanRoute = route.replace(/^\/+/, '');
        const outDir = path.join(DIST_DIR, cleanRoute);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
      }
      renderedCount++;
    }
    console.log(`✓ Prerendered ${renderedCount} static routes into ${DIST_DIR}`);
  } finally {
    ws.close();
    chrome.kill();
    server.close();
    await new Promise((r) => setTimeout(r, 300));
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp handle release delay
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
