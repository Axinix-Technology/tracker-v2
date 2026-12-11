# AXINIX TECHNOLOGIES — Desktop Homepage Implementation Plan

> **Document:** `AXINIX_HOMEPAGE_IMPLEMENTATION_PLAN.md`  
> **Scope:** Desktop Homepage (`External/src/pages/index.jsx`) + Required Shell/Token Fixes (`External/`)  
> **Status:** FROZEN & READY FOR HUMAN APPROVAL TO BEGIN IMPLEMENTATION  
> **Review Protocol:** Three-Agent Independent Review & Verification System (Challenger Lead + Auditor + Researcher)  

---

## 1. Executive Summary

This plan specifies the redesign of the **Axinix Technologies** desktop homepage (`External/src/pages/index.jsx`) so that an ordinary prospective customer—a business owner, operations manager, entrepreneur, or organization lead—immediately understands **who Axinix is, what it builds, why it is credible, and how to start a conversation**.

Following the final **5-Point Freeze Review** (**The Challenger** leading, **The Auditor** validating technical/backend truth, and **The Researcher** independently verifying both):
1. **Company-Level Hero Positioning:** Anchors the hero on **"Technology Built Around the Way Your Business Works."** with a plain-English lead naming **Workhub** (ready-to-use business platform) alongside **custom operations software, web apps, and mobile apps**.
2. **Authentic Product Previews:** Explicitly labels `HeroOperationsSnapshot` and `WorkflowOutcomePreview` as **"Illustrative Interface Preview"** (since `External/public/` has zero real Workhub screenshots), visually separates Workhub from Custom Business Tools, uses structural-only states, and removes any implication of unbuilt third-party integrations.
3. **Defensible Customer Claims:** Replaces all ambiguous or absolute-sounding phrases (*"Everything Updates Once"*, *"Live Team & Branch Visibility"*, *"Your Data Stays Private"*, *"Everyone Sees Only What They Should"*, *"Built to Grow With You"*) with specific, backend-verified benefits.
4. **Zero Information Repetition (Strict Single-Job Per Beat):** Cuts Beat 2's redundant 4-scenario list, moves permission/data assurances solely to Beat 5, and scopes Beat 4 strictly to demonstrating real capabilities.
5. **Plain Customer Language:** Eliminates acronyms and buzzwords (`All-in-One`, `ERP`, `CRM`, `Integrations`) from homepage copy, reserving deep technical specs for `/solutions` and `/workhub`.

**Execution Boundary:** No source code, components, `package.json`, or styles have been modified. Implementation begins only after human sign-off on Section 16.

---

## 2. Brand Positioning & Final Design Direction

- **Brand Positioning:** Axinix Technologies is a technology engineering company that builds its own software products (**Workhub**) as well as custom business systems, web apps, and mobile apps for growing organizations across industries.
- **Creative Concept:** **"Clarity Over Chaos"** — an editorial, customer-first homepage pairing plain-English serif headlines with clean, illustrative software previews.
- **Polarized Editorial Contrast:**
  - **Beats 1 (Hero) & 6 (Closing CTA)** are anchored in **Deep Obsidian (`#061126`)** to unify seamlessly with the permanently dark `Navbar.jsx` (`bg-[#061126]/90`) and `Footer.jsx` (`bg-[#050D1E]`).
  - **Beats 2–5** are **theme-aware** (`light` default `#F8FAFC`/`#FFFFFF` per `ThemeContext.jsx`, with full `dark` mode `#061126`/`#0A1938` support).
- **Typography:**
  - **Display (`Playfair Display`):** Editorial headlines (`clamp(2.25rem, 3.8vw, 4rem)`, `-0.02em` tracking, `1.08` line-height).
  - **Body & UI (`Inter`):** `16px–18px` body (`max-w-[60ch]`), `12px` uppercase tracked eyebrows (`0.12em`).
- **Color & Contrast Discipline:**
  - `#C69A43` / `#E5C378` gold is used **strictly** on `#061126` obsidian surfaces (Beats 1 & 6, `Navbar.jsx`, `7.43:1`–`11.12:1` contrast) and never as text on light `#F8FAFC`/`#FFFFFF` surfaces (where `#C69A43` fails at `2.48:1`–`2.59:1`).
  - Light-mode Beats 2–5 use `#0F172A` (`17.4:1`), `#0E77C6` (`4.65:1`), and `--gold-text: #8A6318` (`>=4.5:1`).

---

## 3. Decisions and Rationale

| Decision | Rationale |
|---|---|
| **Hero: *"Technology Built Around the Way Your Business Works."*** | Establishes Axinix as a technology engineering company first (not a productivity SaaS ad), while the lead names both Workhub and custom software/apps. |
| **Explicit *"Illustrative Interface Preview"* Labels** | `External/public/` contains no real Workhub screenshots. Labeling recreated UI previews prevents misleading visitors into thinking they are live customer dashboards. |
| **Defensible Claims Over Absolute Guarantees** | Replaces *"Live"*, *"Stays Private"*, and *"Updates Once"* with backend-verified, qualified benefits (*Up-to-Date*, *Separated Company Data*, *Enter Information Once, Share Across Your Team*). |
| **Strict Single-Job Per Beat** | Eliminates repeating "Workhub + custom software" and "replace spreadsheets" across Beats 1–5; each beat now carries one distinct job. |
| **Plain Language (`Custom Business Systems`, `Web & Mobile Apps`)** | Removes `All-in-One`, `ERP`, `CRM`, and `Integrations` from homepage copy so non-technical business owners understand immediately without implying unbuilt connectors. |

---

## 4. Desktop Homepage Specification (Strict Single-Job 6-Beat Narrative)

### Beat 1 — Identify Axinix (`HeroOperationsSection`)
- **Single Job:** Identify who Axinix is and what it builds.
- **Visitor's question:** *What is Axinix, and what do they build?*
- **Final Customer-Facing Copy:**
  - **Eyebrow:** `AXINIX TECHNOLOGIES · BUSINESS SOFTWARE & CUSTOM SYSTEMS`
  - **H1:** *"Technology Built Around the Way Your Business Works."*
  - **Lead:** *"Axinix builds Workhub—our ready-to-use business platform—alongside custom operations software, web apps, and mobile apps for growing companies."*
  - **CTAs:** `Explore Workhub` (`/workhub`) · `Talk to Our Team` (`/contact`)
- **Main visual element:** `HeroOperationsSnapshot.jsx` on `#061126` obsidian, labeled *"Illustrative Interface Preview"*, with **two visually distinct cards**:
  1. **Workhub Workspace:** Structural states (*Team Attendance · Active*, *Task Approval · Pending Review*, *Invoice Status · Paid*).
  2. **Custom Software & Apps:** Structural card (*Custom Business Tools & Portals · Built for Your Workflow*).
- **What we deliberately chose not to show:** Abstract topology SVGs, fake client/employee names, `All-in-One` / `ERP` jargon, or unverified `99.99% Uptime SLA` claims.

### Beat 2 — Explain Purpose & Philosophy (`WhereWeHelpSection`)
- **Single Job:** Explain why Axinix exists, today's focus vs. long-term vision, and link to company/industry pages.
- **Visitor's question:** *Who is behind Axinix, and what is their long-term direction?*
- **Final Customer-Facing Copy:**
  - **H2:** *"One Partner for Your Daily Operations—and Your Long-Term Growth."*
  - **Content:** Two concise editorial blocks separating **Today's Focus** (*helping growing organizations replace manual work with dependable software*) from **Long-Term Direction** (*building modern business platforms and custom technology that scale across industries*). Links: `About Axinix` (`/about`), `Industries` (`/industries`).
- **Main visual element:** Clean 2-column editorial typography with hairline rules (no 4-scenario list duplicating Beat 4, no decorative SVG).
- **What we deliberately chose not to show:** Repeated Workhub/custom pitch, Beat 4's capability list, or "temporary patches" jargon.

### Beat 3 — Make Customer Problems Relatable (`SpreadsheetComparisonSection`)
- **Single Job:** Contrast everyday spreadsheet/chat friction with a shared workspace.
- **Visitor's question:** *Why should we move away from our current spreadsheets and disconnected chats?*
- **Final Customer-Facing Copy:**
  - **H2:** *"Scattered Spreadsheets vs. One Clear Place to Work."*
  - **Toggle:** `With Scattered Tools` ↔ `With One Shared System`
  - **4 Defensible Contrasts:**
    1. *Manual Re-Entry* → **Enter Information Once, Share Across Your Team**
    2. *Scattered Approvals* → **Clear Sign-Offs**
    3. *Delayed Updates* → **Up-to-Date Team and Branch Overview**
    4. *Chasing Status Updates* → **Clear Ownership & Due Dates**
- **Main visual element:** Clean editorial Before/After workflow strip with minimal Lucide icons (no heavy node-and-bus SVG).
- **What we deliberately chose not to show:** Data/permission assurances (moved solely to Beat 5) or internal terms like *"Operational Pipeline"*.

### Beat 4 — Demonstrate Real Capabilities (`CapabilitiesShowcaseSection`)
- **Single Job:** Demonstrate what Axinix's products and custom engineering actually do.
- **Visitor's question:** *What does Workhub look like in practice, and what custom systems can Axinix build?*
- **Final Customer-Facing Copy:**
  - **H2:** *"Ready-Made Where You Need Speed. Custom-Built Where You Need Fit."*
  - **Tab 1 — Workhub:** Grouped into 4 human outcomes (*People & Payroll*, *Sales & Clients*, *Projects & Support*, *Accounts & Reports*) linking to `/workhub`.
  - **Tab 2 — Custom Business Systems:** Tailored multi-branch operations, approval workflows, and reporting tools linking to `/solutions`.
  - **Tab 3 — Web & Mobile Apps:** Customer portals, internal web tools, and mobile apps linking to `/services`.
- **Main visual element:** `WorkflowOutcomePreview.jsx` labeled *"Illustrative Interface Preview"* showing visually distinct workflow cards per tab (zero fake customer data, zero implied third-party integrations).
- **What we deliberately chose not to show:** Repeated Beat 1 company intro, `ERP`/`CRM`/`Integrations` buzzwords, backend layer diagrams, or a 15-module list.

### Beat 5 — How to Work With Axinix & Credibility (`EngagementPathsSection`)
- **Single Job:** Explain how customers engage Axinix and establish defensible trust.
- **Visitor's question:** *Should I start with Workhub or custom software, and how is my company's data handled?*
- **Final Customer-Facing Copy:**
  - **H2:** *"Start With Workhub, or Build Something Custom."*
  - **Path A:** *Use Workhub Ready-Made* (onboard your teams across HR, sales & client tracking, projects, and accounts) → `/workhub`.
  - **Path B:** *Build Custom Software* (design and build software tailored to your exact business process) → `/solutions` & `/products`.
  - **3 Defensible Credibility Assurances:**
    1. **Separated Company Data** *(Stored in a dedicated database for your business)*
    2. **Role-Based Team Permissions** *(Control what staff, managers, and branch leads can view or approve)*
    3. **Designed for Changing Operations** *(Add teams, branches, or custom features without starting over)*
- **Main visual element:** Pure editorial 2-column paths + 3-column assurance row (no extra diagrams).
- **What we deliberately chose not to show:** Absolute security guarantees or developer-rule jargon.

### Beat 6 — Invite Contact (`ClosingConversationSection`)
- **Single Job:** Offer a clear, low-friction invitation to start a conversation.
- **Visitor's question:** *How do I talk to Axinix without committing to a complicated process?*
- **Final Customer-Facing Copy:**
  - **H2:** *"Tell Us What's Slowing Your Team Down."*
  - **Subtitle:** *"Whether you want a walkthrough of Workhub or need custom software built for your operations, our team is ready to help."*
  - **CTAs:** `Talk to Our Team` (`/contact`) · `Explore Workhub` (`/workhub`)
- **Main visual element:** Deep `#061126` obsidian typographic band matching `Footer.jsx`.

---

## 5. Architecture and Component Tree

```mermaid
flowchart TD
    ML["MainLayout.jsx (overflow-x-clip)"] --> AB["AnnouncementBar.jsx"]
    ML --> NB["Navbar.jsx (5 links + Mobile Drawer + Theme Toggle + Contact)"]
    ML --> PT["PageTransition.jsx"]
    PT --> HP["src/pages/index.jsx (HomePage)"]
    HP --> B1["HeroOperationsSection.jsx (Obsidian #061126 + HeroOperationsSnapshot)"]
    HP --> B2["WhereWeHelpSection.jsx (Purpose & Vision)"]
    HP --> B3["SpreadsheetComparisonSection.jsx (Interactive Before/After)"]
    HP --> B4["CapabilitiesShowcaseSection.jsx (3-Tab WorkflowOutcomePreview)"]
    HP --> B5["EngagementPathsSection.jsx (2 Paths + 3 Defensible Assurances)"]
    HP --> B6["ClosingConversationSection.jsx (Obsidian #061126)"]
    ML --> FT["Footer.jsx (Includes /workhub + Canonical Routes)"]
```

- **Strict Routing Rule:** All new section and preview components live in `External/src/components/home/`. Nothing other than `index.jsx` is added to `External/src/pages/`.
- **Verified Content Module:** `External/src/data/homepageData.js` holds all homepage copy, excluding unverified `COMPANY_STATS` or `Sample Client:` records from `data.js`.

---

## 6. File-by-File Change Matrix

| File / Path | Action | Responsibility | Dependencies | Risk |
|---|---|---|---|---|
| `External/src/layouts/MainLayout.jsx` | Modify | Change `overflow-x-hidden` (L45) → `overflow-x-clip`; remove duplicate `scrollTo` (L15–18); add `focus-visible:ring-2` (L82) | `PageTransition.jsx` | Low |
| `External/src/index.css` | Modify | Change `overflow-x: hidden` (L79) → `overflow-x: clip`; bind `--color-gold: var(--gold)`; add `--gold-text: #8A6318`; add `@media (prefers-reduced-motion: reduce)` guards | Tailwind v4 `@theme` | Low |
| `External/src/components/ui/Button.jsx` | Modify | Update `outline` variant (L19) from `border-white/20` to `border-border` for light-mode visibility | `index.css` tokens | Low |
| `External/src/components/Navbar.jsx` | Modify | Restore 5 canonical links (`Solutions`, `Workhub`, `Services`, `About`, `Careers`), add accessible mobile drawer (`md:hidden`), replace `focus:outline-none` with `focus-visible:ring-2` | `sitemap.xml`, `routeMeta.js` | Medium |
| `External/src/components/Footer.jsx` | Modify | Add `/workhub` link; verify all links match `sitemap.xml` | `sitemap.xml` | Low |
| `External/vite.config.js` | Modify | Add `vendor-motion` manual chunk for `node_modules/motion` | Rollup build | Low |
| `External/src/data/homepageData.js` | Create | Verified customer-first copy, comparisons, 3 Beat-4 tabs, 2 paths, 3 defensible assurances | `axinix-brand-context` | Low |
| `External/src/components/home/HeroOperationsSnapshot.jsx` | Create | Beat 1 Dual-Capability preview labeled `"Illustrative Interface Preview"` (Workhub vs. Custom Software & Apps visually distinct) | `lucide-react`, `motion/react` | Medium |
| `External/src/components/home/WorkflowOutcomePreview.jsx` | Create | Beat 4 3-Tab preview labeled `"Illustrative Interface Preview"` (*Workhub*, *Custom Business Systems*, *Web & Mobile Apps*) | `lucide-react`, `motion/react` | Medium |
| `External/src/components/home/*.jsx` | Create | 6 beat sections (`HeroOperationsSection`, `WhereWeHelpSection`, `SpreadsheetComparisonSection`, `CapabilitiesShowcaseSection`, `EngagementPathsSection`, `ClosingConversationSection`) | `homepageData.js`, `Button.jsx` | Medium |
| `External/src/pages/index.jsx` | Modify | Compose the 6-beat desktop homepage | `components/home/*` | Medium |

---

## 7. Visual Asset & Product Demonstration Plan

- **Chosen Approach:** Recreated, uncluttered HTML/Tailwind UI previews (`HeroOperationsSnapshot.jsx` and `WorkflowOutcomePreview.jsx`) because `External/public/` contains **no** actual Workhub screenshots.
- **Factual Limitations & Safeguards:**
  - Both components render a clear `"Illustrative Interface Preview"` caption.
  - Only structural/descriptive workflow states are shown—zero fake customer names, employee names, company logos, revenue, or performance metrics.
  - Workhub cards and Custom Software cards use distinct visual headers/tags so visitors never confuse ready-made Workhub features with custom builds.
  - No unbuilt third-party integrations or automated connectors are implied.

---

## 8. Interaction, Motion, SEO, Performance & Accessibility

- **Heading Hierarchy:** Exactly **one `<h1>`** in Beat 1; Beats 2–6 use `<h2>`, sub-items use `<h3>` (`prerender.mjs` & `seo.test.mjs` compliant).
- **No-JS Crawlability:** Beat 4's default tab (*Workhub*) and all Beats 1–6 copy render directly in the DOM on initial load (`textOnly.length > 200`).
- **WCAG 2.1 AA Contrast:** Beats 1 & 6 (`#061126` obsidian) use `text-white` (`18.4:1`), `text-slate-200` (`14.2:1`), `#E5C378` (`11.12:1`); Beats 2–5 (light `#F8FAFC`/`#FFFFFF`) use `#0F172A` (`17.4:1`), `#0E77C6` (`4.65:1`), `--gold-text: #8A6318` (`>=4.5:1`). `#C69A43` is strictly banned from light-mode text.
- **Reduced Motion & Keyboard:** `useReducedMotion()` + `@media (prefers-reduced-motion: reduce)` disable loops/transitions; WAI-ARIA `tablist`/`tab`/`tabpanel` with arrow-key navigation on Beat 4; `focus-visible:ring-2` across all interactive controls.

---

## 9. Phased Implementation Roadmap

1. **Phase A — Shell, Tokens & Navigation Foundations:** `MainLayout.jsx`, `index.css`, `Button.jsx`, `vite.config.js`, `Navbar.jsx`, `Footer.jsx`. Gate: `npm run build` & `npm test` pass.
2. **Phase B — Verified Data & Illustrative Preview Components:** `homepageData.js`, `HeroOperationsSnapshot.jsx`, `WorkflowOutcomePreview.jsx`.
3. **Phase C — 6-Beat Homepage Sections & Integration:** 6 section components in `components/home/` + `src/pages/index.jsx`.
4. **Phase D — Build, Prerender & Browser Verification:** `npm run build`, `npm test`, and browser checks across `1280×720`, `1440×900`, `1920×1080`, Tablet, and Mobile (light/dark, reduced motion, zero console/network errors).

---

## 10. Testing and Acceptance Criteria

- [ ] `npm run build` succeeds (`vite build && node scripts/prerender.mjs`).
- [ ] `npm test` passes (`seo.test.mjs`: `h1Count === 1`, zero broken links, `textOnly.length > 200`; `contact-form.test.mjs` passes).
- [ ] **1280×720:** Beat 1 `<h1>`, lead, CTAs, and `HeroOperationsSnapshot` fit above the fold with zero horizontal overflow.
- [ ] **1440×900, 1920×1080, Tablet, Mobile:** Clean responsive alignment, `Navbar` mobile drawer works via click & `Escape`.
- [ ] **Preview Authenticity:** `"Illustrative Interface Preview"` visible on Beat 1 & Beat 4 previews; zero fabricated names/metrics/integrations.
- [ ] **Accessibility & Contrast:** WCAG 2.1 AA contrast in light & dark themes; keyboard navigation and `prefers-reduced-motion: reduce` verified.

---

## 11. Risk Register

| Risk | Severity | Likelihood | Mitigation | Validation |
|---|---|---|---|---|
| Obsidian Beat 1/6 inheriting `.text-foreground` in light mode | High | Medium | Use explicit `text-white` / `text-slate-200` on Beats 1 & 6 | Light-mode DOM/visual check |
| `#C69A43` gold text failing WCAG AA on light Beats 2–5 | High | High | Ban `#C69A43` text on light surfaces; use `--royal` or `--gold-text` | Contrast audit |
| Illustrative previews mistaken for live customer data | Medium | Low | Explicit `"Illustrative Interface Preview"` label + structural-only states | Copy & visual audit |
| `Navbar.jsx` 5-link update breaking mobile or `seo.test.mjs` | Medium | Low | Canonical `sitemap.xml` paths + `md:hidden` drawer | `npm test` + mobile check |

---

## 12. Rollback Strategy

- Existing components (`HeroBanner.jsx`, `HeroVisualHub.jsx`, `AlternatingFeatureShowcase.jsx`, `ComparisonSection.jsx`, `WhyChooseUsGrid.jsx`, `TestimonialSlider.jsx`) and inner pages remain untouched on disk. Reverting `External/src/pages/index.jsx` restores the prior homepage immediately.

---

## 13. Final Copy, Trust and Customer Interpretation Review

### 13.1 Hero Positioning Decision
- **Evaluated:** *"Run Your Business Without the Software Chaos."* (rejected: reads like a productivity SaaS ad, hides technology engineering identity) vs. **"Technology Built Around the Way Your Business Works."** (selected).
- **Final Lockup:** **"Technology Built Around the Way Your Business Works."** + *"Axinix builds Workhub—our ready-to-use business platform—alongside custom operations software, web apps, and mobile apps for growing companies."*
- **Evidence:** Verified by Auditor & Researcher against `axinix-brand-context/SKILL.md:12-25`.

### 13.2 Product Preview Authenticity
- **Verified Fact (`External/public/`):** Zero real Workhub screenshots exist in the repository (`External/src/assets/` does not exist; `External/public/` holds logos/emblems and `hero_concept_1..3`).
- **Decision:** Both `HeroOperationsSnapshot` and `WorkflowOutcomePreview` are explicitly labeled **"Illustrative Interface Preview"**, visually separate Workhub from Custom Software & Apps, use structural states only, and remove any `"Integrations"` implication.

### 13.3 Claim Accuracy Audit (All 5 Phrases Verified & Replaced)
| Original Phrase | Replacement | Backend Verification (`Researcher` & `Auditor`) |
|---|---|---|
| `"Everything Updates Once."` | **"Enter Information Once, Share Across Your Team"** | **`VERIFIED`** — Single tenant DB sharing `hr`, `attendance`, `tasks`, `billing`, `crm` |
| `"Live Team & Branch Visibility."` | **"Up-to-Date Team and Branch Overview"** | **`VERIFIED`** — `backend/dashboard/`, `attendance/`, `tasks/`, `Company` |
| `"Your Data Stays Private."` | **"Separated Company Data"** *(Dedicated database per business)* | **`VERIFIED`** — `backend/control_plane/` physical DB-per-tenant isolation |
| `"Everyone Sees Only What They Should."` | **"Role-Based Team Permissions"** *(Control what leads/staff view or approve)* | **`VERIFIED`** — `Role` + `AccessPolicy` + `PolicyEngine` in `backend/users/` |
| `"Built to Grow With You."` | **"Designed for Changing Operations"** *(Add teams, branches, or custom features)* | **`VERIFIED`** — Modular 15-app architecture + configurable `Workflow` + custom dev |

### 13.4 Information Repetition & Customer Language Audit
- **Deduplication (`VERIFIED`):** Cut Beat 2's 4-scenario list (duplicating Beat 4), moved permission/data assurances solely to Beat 5 (replacing Beat 3's 4th row with *"Chasing Status Updates → Clear Ownership & Due Dates"*), and scoped Beat 4 strictly to demonstrating capabilities.
- **Plain-Language Replacements (`VERIFIED`):** Replaced `"All-in-One"` → `"ready-to-use business platform"`, `"ERP"` → `"Custom Business Systems"`, `"CRM"` → `"sales & client tracking"`, `"Integrations"` → `"Web & Mobile Apps"`, `"Custom Workflows & Portals"` → `"Custom Business Tools & Portals"`.

### 13.5 Unresolved Preferences (Disclosed)
1. **Dark vs. Light Default:** Keeping `light` default (`ThemeContext.jsx`) with `#061126` obsidian bookends (Beats 1 & 6) preserves inner-page consistency; switching the sitewide default to `dark` remains an open preference.
2. **Shared Shell Scope:** Restoring 5 links in `Navbar.jsx` and adding `/workhub` to `Footer.jsx` touches shared shell files beyond `pages/index.jsx` to prevent orphan routes.

---

## 14. Human Decisions Requiring Approval

1. **Approve [AXINIX_HOMEPAGE_IMPLEMENTATION_PLAN.md](file:///d:/Axinix%20Projects/tracker-v2/AXINIX_HOMEPAGE_IMPLEMENTATION_PLAN.md)** to begin Phase A–D desktop homepage implementation?
2. **Theme Default:** Confirm **Light default with `#061126` Obsidian bookends** (Beats 1 & 6), or switch the sitewide default to **Dark (`#061126`)**?
3. **Shared Shell Scope:** Confirm updating `Navbar.jsx` (5 links + mobile drawer) and `Footer.jsx` (`/workhub` link) alongside `External/src/pages/index.jsx`?
