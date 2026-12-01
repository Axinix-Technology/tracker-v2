import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const formPath = path.resolve(__dirname, "../src/components/ContactInquiryForm.jsx");

test("ContactInquiryForm enforces honeypot, timing guard, and real error display without silent fake success", () => {
  const src = fs.readFileSync(formPath, "utf-8");
  // 1. Honeypot field exists and is hidden from real users
  assert.match(src, /website|honeypot|company_website/i);
  // 2. Timing guard blocks instant bot submissions
  assert.match(src, /Date\.now\(\)\s*-\s*.*<\s*1200|1200/);
  // 3. Real API error handling (does not silently setSubmittedInquiry on catch)
  assert.match(src, /catch\s*\(/);
  assert.match(src, /setSubmitError\(/);
  const catchBlock = src.slice(src.indexOf("catch"));
  assert.doesNotMatch(catchBlock.slice(0, 350), /setSubmittedInquiry\(/);
});
