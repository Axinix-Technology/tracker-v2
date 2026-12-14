# AXINIX External Website — Pages Content Guide

This document describes what each page in `External/src/pages/` renders, based on direct inspection of the source code.

- **Routing:** Routes are generated automatically by `vite-plugin-pages` (`dirs: 'src/pages'`, `resolver: 'react'` in `External/vite.config.js`), combined with legacy `<Navigate>` redirects in `External/src/App.jsx`.
- **Layout Shell (`External/src/layouts/MainLayout.jsx`):**
  - **Admin routes (`/admin*`):** Minimal shell (`SeoHead`, `<Outlet />`, `ToastContainer` — no public `Navbar`, `AnnouncementBar`, or `Footer`).
  - **Story Home (`/`):** Dark `#061126` shell (`SeoHead`, `Navbar` reacting to `axinix:poc-env`, `<PageTransition><Outlet /></PageTransition>`, `Footer`, `ToastContainer`).
  - **All other routes:** Full shell (`SeoHead`, `PagePreloader`, ambient `.brand-page-glow`, dismissible `AnnouncementBar`, `Navbar`, `PageTransition`, `Footer`, `ToastContainer`, and floating `Back to top` button).
- **Total Documented Pages:** 29 files across 10 sections.

---

## Module Index

| Section | Pages | Jump to |
| :--- | :---: | :--- |
| Home, About & Fallbacks | 5 | [Home, About & Fallbacks](#1-home-about--fallbacks) |
| Admin CMS | 2 | [Admin CMS](#2-admin-cms) |
| Careers | 1 | [Careers](#3-careers) |
| Contact | 2 | [Contact](#4-contact) |
| Help & Policies | 10 | [Help & Policies](#5-help--policies) |
| Industries | 2 | [Industries](#6-industries) |
| Products & Categories | 2 | [Products & Categories](#7-products--categories) |
| Services | 2 | [Services](#8-services) |
| Solutions | 2 | [Solutions](#9-solutions) |
| Workhub Platform | 1 | [Workhub Platform](#10-workhub-platform) |

---

## 1. Home, About & Fallbacks

### 1.1 `index.jsx`
- **Route:** `/`
- **Content:** Three stacked full-width blocks on `bg-[#061126]`:
  1. **`HeroOperationsSection`:** Full-viewport (`100dvh`) centered hero with `HeroBrandStageSvg`, `/axinix-wordmark.svg`, H1 (`"Software that runs your business, built and supported by one team."`), lead copy, two CTAs (`"Book a 20-minute demo"` → `/contact`, `"WhatsApp us"` → external WhatsApp link), plus below-the-fold 2-column segment list (`/industries/textile`, `/workhub`, `/solutions/school`, `/industries/restaurant`) and Sri Kaliguhan Clothings (SKG) proof line.
  2. **`AxinixExperience`:** Scroll-driven 3D WebGL storytelling runway (`PersistentCanvas` + `HTMLOverlay`) with story rail (`01 Workhub`, `02 Retail ERP`, `03 Chai Point POS`), act rail, projected micro-tags/callouts, narrative slab with progress bar, and final-scene CTAs. Falls back to `StaticArchitecturalFallback` when `prefers-reduced-motion` is enabled or WebGL is unsupported.
  3. **`TestimonialsSection`:** `"Client Stories & Testimonials"` rendering `TestimonialSlider` when `TESTIMONIALS` has items, or the empty placeholder card with `"Start a Conversation"` link (`/contact`).

### 1.2 `home/index.jsx`
- **Route:** `/home`
- **Content:** Redirects to `/`.

### 1.3 `[...all].jsx`
- **Route:** Catch-all `*`
- **Content:** Re-exports `NotFoundPage` from `not-found/index.jsx`.

### 1.4 `not-found/index.jsx`
- **Route:** `/not-found`
- **Content:** Centered 404 screen with `Compass` icon, `"Error 404"` eyebrow, `"Page Not Located"` heading, explanatory copy, `"Return to Home"` (`/`), and `"Browse Solutions"` (`/solutions`) buttons.

### 1.5 `about/index.jsx`
- **Route:** `/about`
- **Content:** `PageBanner` (`"About AXINIX TECHNOLOGIES"`, badge `"Enterprise Story"`), 2-column Vision & Mission cards (`Our Vision`, `Our Mission`), `Core Principles Guiding Every Build` card (`WhyChooseUsGrid` rendering 4 items), dark `"Join Our Engineering & Product Team"` careers banner (`"Explore Career Openings"` → `/careers`), and `CtaBanner` (`"Start Building With AXINIX Today"`).

---

## 2. Admin CMS

### 2.1 `admin/index.jsx`
- **Route:** `/admin` (protected by `AdminAuthGuard`; redirects unauthenticated users to `/admin/login`).
- **Content:** `AdminHeader` (CMS title, `LIVE DB` indicator, `Sync DB`, `View Public Website`, `Change Password` modal, `Sign Out`), sticky 10-tab bar, and active tab panel:
  1. `profile` (`AdminProfileTab`): `company_profile` form (brand/legal name, tagline, vision, URLs, emails, phone, HQ address, social links).
  2. `hero` (`AdminHeroBannersTab`): 3 editable `site_section_content` cards (`home_hero`, `home_cta`, `footer_meta`).
  3. `feature-cards` (`AdminFeatureCardsTab`): Section header form + reorderable `alternating_feature_cards` list (`ItemEditModal`).
  4. `solutions` (`AdminSolutionsTab`): Searchable `showcase_solution` grid (`ItemEditModal`).
  5. `services` (`AdminServicesTab`): Searchable `showcase_service` grid (`ItemEditModal`).
  6. `industries` (`AdminIndustriesTab`): Searchable `showcase_industry` grid (`ItemEditModal`).
  7. `portfolio` (`AdminPortfolioTab`): Searchable `showcase_portfolio` case study grid (`ItemEditModal`).
  8. `stats` (`AdminStatsAnnouncementsTab`): `showcase_announcement` ticker list + `showcase_stat` metrics grid (`ItemEditModal`).
  9. `testimonials` (`AdminTestimonialsTab`): 2-column `showcase_testimonial` cards (`ItemEditModal`).
  10. `inquiries` (`AdminInquiriesTab`): `website_inquiry` inbox with status filter pills (`All`, `New`, `Contacted`, `Qualified`, `Closed`), search input, left list, and sticky right detail/status-update pane.

### 2.2 `admin/login.jsx`
- **Route:** `/admin/login`
- **Content:** Centered dark glassmorphism card with `"A"` monogram, `"AXINIX Technologies"` heading, error alert banner, `Admin Username or Email` & `Admin Password` inputs, `"Sign In as Administrator"` button, and `"← Return to Public Website"` link (`/`).

---

## 3. Careers

### 3.1 `careers/index.jsx`
- **Route:** `/careers`
- **Content:** `PageBanner` (`"Build the Future of Enterprise Systems"`, badge `"Join AXINIX"`), 3-column grid of 6 `PERKS` cards, Open Positions section (fetches `Published` `job_openings` with fallback to 5 `OPEN_POSITIONS`, department filter pills, job cards with `"Urgent Hire"` badge and skill tags; live HRMS jobs open an inline **HRMS Job Application Modal** submitting to `candidate`, while static jobs link to `/contact`), General Application callout (`"Submit General CV"`), and `CtaBanner`.

---

## 4. Contact

### 4.1 `contact/create.jsx`
- **Route:** `/contact/create`
- **Content:** `PageBanner` (`"Let's Build Something Powerful Together"`, badge `"Get in Touch"`, `"Back"` button) + `ContactInquiryForm`:
  - **Left Column:** `"Project Inquiry & Proposal Request"` form (`Your Name*`, `Company Name*`, `Business Email*`, `Phone Number*`, `Industry Sector`, `Primary Service / Solution` auto-populated from `?service`/`?subject`, `Estimated Project Budget`, `Message / Project Requirements*`, hidden honeypot + bot-timing guard, `"Send Project Inquiry"` submitting `website_inquiry`) or `"Inquiry Dispatched Successfully!"` confirmation card with reference ticket ID.
  - **Right Column:** `"Connect Directly with Our Team"` card (`Direct Phone`, `Email Advisory`, `Corporate Office`, `WhatsApp Chat`, `Google Maps`).

### 4.2 `contact/index.jsx`
- **Route:** `/contact`
- **Content:** Re-exports `ContactCreatePage` from `contact/create.jsx`.

---

## 5. Help & Policies

### 5.1 `help-policies/contact/create.jsx`
- **Route:** `/help-policies/contact/create`
- **Content:** Re-exports `ContactCreatePage` from `contact/create.jsx`.

### 5.2 `help-policies/contact/index.jsx`
- **Route:** `/help-policies/contact`
- **Content:** Re-exports `ContactCreatePage` from `contact/create.jsx`.

### 5.3 `help-policies/cookie-policy/index.jsx`
- **Route:** `/help-policies/cookie-policy`
- **Content:** `PageBanner` (`"Cookie & Local Storage Policy"`, badge `"Data Protection"`), `PolicyContent` header card (`"Zero Third-Party Ad Trackers"`, `"October 2026"`), 3 numbered section cards (`01`–`03`), 5-link Legal & Governance Directory card, and `"Contact Legal Desk"` support callout.

### 5.4 `help-policies/faq/index.jsx`
- **Route:** `/help-policies/faq`
- **Content:** `PageBanner` (`"Help Center & FAQs"`, badge `"Knowledge Base"`), `FaqAccordion` (`"Common Enterprise Inquiries"` with 6 expandable Q&A items), and `CtaBanner` (`"Speak Directly With an AXINIX Systems Consultant"`).

### 5.5 `help-policies/privacy-policy/index.jsx`
- **Route:** `/help-policies/privacy-policy`
- **Content:** `PageBanner` (`"Privacy & Data Governance Policy"`, badge `"Enterprise Compliance"`), `PolicyContent` header card (`"GDPR & Indian DPDP Act Compliant"`, `"October 2026"`), 4 numbered section cards (`01`–`04`), Legal & Governance Directory card, and support callout.

### 5.6 `help-policies/return-policy/index.jsx`
- **Route:** `/help-policies/return-policy`
- **Content:** `PageBanner` (`"Return & Refund Policy"`, badge `"Commercial Protection"`), `PolicyContent` header card (`"30-Day Guarantee"`, `"October 2026"`), 3 numbered section cards (`01`–`03`), Legal & Governance Directory card, and support callout.

### 5.7 `help-policies/returns/index.jsx`
- **Route:** `/help-policies/returns`
- **Content:** Re-exports `help-policies/return-policy/index.jsx`.

### 5.8 `help-policies/shipping/index.jsx`
- **Route:** `/help-policies/shipping`
- **Content:** Re-exports `help-policies/shipping-policy/index.jsx`.

### 5.9 `help-policies/shipping-policy/index.jsx`
- **Route:** `/help-policies/shipping-policy`
- **Content:** `PageBanner` (`"Shipping & Hardware Logistics Policy"`, badge `"Secure Freight Desk"`), `PolicyContent` header card (`"100% Insured Freight"`, `"October 2026"`), 4 numbered section cards (`01`–`04`), Legal & Governance Directory card, and support callout.

### 5.10 `help-policies/terms/index.jsx`
- **Route:** `/help-policies/terms`
- **Content:** `PageBanner` (`"Terms of Service & Master Services Agreement"`, badge `"Master Agreement"`), `PolicyContent` header card (`"Commercial Governance"`, `"October 2026"`), 4 numbered section cards (`01`–`04`), Legal & Governance Directory card, and support callout.

---

## 6. Industries

### 6.1 `industries/index.jsx`
- **Route:** `/industries`
- **Content:** `PageBanner` (`"Solutions Built Around Your Industry"`, badge `"Industry Specialization"`), `SearchFilterBar` (category filter pills + text search + result count), 3-column `IndustryCard` grid (or `EmptyState` with reset button), and `CtaBanner`.

### 6.2 `industries/[slug].jsx`
- **Route:** `/industries/:slug`
- **Content:** `EmptyState` if slug not found; otherwise `PageBanner` (`"All Industries"` & `"Request Demo"` actions), 4-column `Common Operational Friction` challenges grid, `Engineered Technology Stack` features card, 4-column `Recommended Digital Capabilities` (`ServiceCard`s), conditional `Demonstration Case Studies` (`PortfolioCard`s), `FaqAccordion` (3 industry FAQs), and `CtaBanner`.

---

## 7. Products & Categories

### 7.1 `products/index.jsx`
- **Route:** `/products`
- **Content:** `PageBanner` (`"Enterprise Products, Hardware & Software Suites"`, badge `"Enterprise Commercial Catalog"`), 4-column `Explore by Category` grid (`CategoryCard`s linking to `/category/:slug`), 3-column `All Products & Hardware Terminals` grid (`ProductCard`s with price, period, badge, and `"Request Quote"` link), and `CtaBanner`.

### 7.2 `category/[slug].jsx`
- **Route:** `/category/:slug`
- **Content:** `EmptyState` if slug not found; otherwise `PageBanner` (breadcrumbs `Products > Categories > <name>`), `CategoryShowcase` (active category summary, filtered `ProductCard` grid, and `"Other Categories"` grid), and `CtaBanner`.

---

## 8. Services

### 8.1 `services/index.jsx`
- **Route:** `/services`
- **Content:** `PageBanner` (`"From Digital Presence to Digital Growth"`, badge `"Digital Capabilities"`), `SearchFilterBar` (search input + result count), 3-column `ServiceCard` grid (with `"Explore deliverables & quote"` links to `/services/:id`, or `EmptyState`), and `CtaBanner`.

### 8.2 `services/[id].jsx`
- **Route:** `/services/:id`
- **Content:** `EmptyState` if ID not found; otherwise `PageBanner` (`"All Services"` & `"Request Quote"` actions), 3-column `What's Included` core capabilities grid, `Guaranteed Deliverables` numbered card grid, `FaqAccordion` (3 service FAQs), and `CtaBanner`.

---

## 9. Solutions

### 9.1 `solutions/index.jsx`
- **Route:** `/solutions`
- **Content:** `PageBanner` (`"Everything Your Business Needs. All in One Place."`, badge `"Enterprise Suites"`), `SearchFilterBar` (search input + result count), 3-column `SolutionCard` grid (with `"Explore full specifications"` links to `/solutions/:id`, or `EmptyState`), and `CtaBanner`.

### 9.2 `solutions/[id].jsx`
- **Route:** `/solutions/:id`
- **Content:** `EmptyState` if ID not found; otherwise `PageBanner` (`"Back to List"` & `"Request Demo"` actions), split `System Capabilities` grid + interactive `DashboardPreview` widget (3 auto-rotating/clickable tabs: `ERP`, `POS`, `Cloud`), 4-column `Measurable Business Impact` benefits card, `Industries Utilizing <Solution>` pill links, `FaqAccordion` (3 solution FAQs), and `CtaBanner`.

---

## 10. Workhub Platform

### 10.1 `workhub/index.jsx`
- **Route:** `/workhub`
- **Content:**
  - `PageBanner` (`"Workhub Modular Business Operating Platform"`, badge `"Enterprise SaaS Monolith (v4.3.0)"`).
  - **`WorkhubModuleCalculator`:** Fetches active `module` records; provides category filter tabs, search input, dependency-aware selectable module cards (expandable feature drawers + per-user monthly price), and sticky **Modular Estimation** sidebar (Annual `-20%` vs Monthly toggle, `5–250` user slider, selected chips, INR total, `"Deploy 14-Day Free Trial"` CTA to `/contact`).
  - **`ComparisonSection`:** Interactive 2-way toggle (`Traditional Setup (Without AXINIX)` vs `Unified AXINIX Ecosystem`) comparing 4 pillars.
  - **Platform Governance:** 3-column architecture cards (`Physical Database-Per-Tenant`, `Graceful Modular Downgrades`, `Automated 30-Day Storage Purge`).
  - **`CtaBanner`:** `"Deploy a Dedicated Workhub Sandbox for Your Team"` (`"Start 14-Day Free Trial"` and `"Schedule Architecture Walkthrough"`).
