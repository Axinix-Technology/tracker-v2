import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const heroPath = path.resolve(__dirname, "../src/components/home/HeroOperationsSection.jsx");
const dataPath = path.resolve(__dirname, "../src/data/homepageData.js");
const clientPath = path.resolve(__dirname, "../src/api/client.js");

test("HeroOperationsSection renders immediately without splash lock, infinite loops, or nested interactive elements", () => {
  const src = fs.readFileSync(heroPath, "utf-8");

  assert.doesNotMatch(src, /SPLASH_DONE_EVENT/);
  assert.doesNotMatch(src, /repeat:\s*Infinity/);
  assert.doesNotMatch(src, /<Link[\s\S]*?<Button/);
  assert.match(src, /buttonVariants\(/);
  assert.match(src, /segments\.map\(/);
  assert.match(src, /<Link[\s\S]*?to=\{segment\.href\}/);
});

test("HERO_CONTENT has verified positioning copy, 4 segments, SKG proof, and no unverified claims", () => {
  const src = fs.readFileSync(dataPath, "utf-8");

  assert.match(src, /Software that runs your business, built and supported by one team\./);
  assert.match(src, /Book a 20-minute demo/);
  assert.match(src, /WhatsApp us/);
  assert.match(src, /Sri Kaliguhan Clothings \(SKG\)/);
  assert.doesNotMatch(src, /150\+|99\.4%|AR\.I\.S/);
});

test("API client normalizes trailing /api on VITE_API_URL to avoid /api/api double prefixing", () => {
  const src = fs.readFileSync(clientPath, "utf-8");
  assert.match(src, /\.replace\(\/\\\/api\$\/i,\s*['"]['"]\)/);
});
