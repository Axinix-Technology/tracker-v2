import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const externalDir = path.resolve(__dirname, "..");
const distDir = path.join(externalDir, "dist");
const publicDir = path.join(externalDir, "public");

function stripTags(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
}

test("robots.txt and sitemap.xml exist and are valid", () => {
  const robots = fs.readFileSync(path.join(publicDir, "robots.txt"), "utf-8");
  assert.match(robots, /User-agent:\s*\*/i);
  assert.match(robots, /Allow:\s*\//);
  assert.match(robots, /Disallow:\s*\/admin/);
  assert.match(robots, /Sitemap:\s*https:\/\/www\.axinixtechnologies\.com\/sitemap\.xml/);

  const sitemap = fs.readFileSync(path.join(publicDir, "sitemap.xml"), "utf-8");
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.length >= 50, `Expected >= 50 canonical URLs in sitemap.xml, found ${urls.length}`);
  for (const url of urls) {
    assert.ok(url.startsWith("https://www.axinixtechnologies.com"), `Non-canonical URL in sitemap: ${url}`);
    assert.ok(!url.includes("/admin"), `Admin URL leaked into sitemap: ${url}`);
  }
});

test("all prerendered pages have unique titles, descriptions, canonical, 1 h1, JSON-LD, no-JS content, and 0 broken internal links", () => {
  assert.ok(fs.existsSync(distDir), "External/dist must exist (run npm run build first)");
  const sitemap = fs.readFileSync(path.join(publicDir, "sitemap.xml"), "utf-8");
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);

  const titles = new Map();
  const descriptions = new Map();
  const internalLinks = new Set();

  for (const url of urls) {
    const routePath = new URL(url).pathname;
    const htmlPath =
      routePath === "/"
        ? path.join(distDir, "index.html")
        : path.join(distDir, routePath.replace(/^\//, ""), "index.html");

    assert.ok(fs.existsSync(htmlPath), `Missing prerendered HTML for ${routePath} at ${htmlPath}`);
    const html = fs.readFileSync(htmlPath, "utf-8");

    assert.match(html, /<html[^>]+lang="en"/i, `Missing lang="en" on ${routePath}`);
    assert.match(html, /<meta[^>]+name="viewport"/i, `Missing viewport meta on ${routePath}`);
    assert.doesNotMatch(html, /<meta[^>]+name="robots"[^>]+noindex/i, `Stray noindex on indexable route ${routePath}`);

    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    assert.ok(titleMatch && titleMatch[1].trim().length > 5, `Missing/short <title> on ${routePath}`);
    const title = titleMatch[1].trim();
    assert.ok(!titles.has(title), `Duplicate <title> "${title}" on ${routePath} and ${titles.get(title)}`);
    titles.set(title, routePath);

    const descMatch = html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
    assert.ok(descMatch && descMatch[1].trim().length > 20, `Missing/short meta description on ${routePath}`);
    const desc = descMatch[1].trim();
    assert.ok(!descriptions.has(desc), `Duplicate meta description on ${routePath} and ${descriptions.get(desc)}`);
    descriptions.set(desc, routePath);

    assert.match(html, new RegExp(`<link[^>]+rel="canonical"[^>]+href="${url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "i"), `Missing canonical tag for ${url}`);
    assert.match(html, /<meta[^>]+property="og:title"/i, `Missing og:title on ${routePath}`);
    assert.match(html, /<meta[^>]+name="twitter:card"/i, `Missing twitter:card on ${routePath}`);
    assert.match(html, /application\/ld\+json/i, `Missing JSON-LD on ${routePath}`);

    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    assert.equal(h1Count, 1, `Expected exactly 1 <h1> on ${routePath}, found ${h1Count}`);

    // Verify real content is rendered without JS
    const textOnly = stripTags(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    assert.ok(textOnly.length > 200, `Insufficient no-JS visible content on ${routePath}`);

    for (const m of html.matchAll(/<a[^>]+href="(\/[^"#?]*)"/gi)) {
      internalLinks.add(m[1]);
    }
  }

  for (const href of internalLinks) {
    if (href === "/") continue;
    const targetDir = path.join(distDir, href.replace(/^\//, ""), "index.html");
    const targetFile = path.join(distDir, href.replace(/^\//, ""));
    assert.ok(fs.existsSync(targetDir) || fs.existsSync(targetFile), `Broken internal link found in prerendered HTML: ${href}`);
  }

  assert.ok(fs.existsSync(path.join(distDir, "404.html")), "Missing prerendered 404.html");
});
