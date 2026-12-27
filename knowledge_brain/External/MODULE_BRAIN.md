# External Marketing Website — Module Brain (`External/`)

## 1. Module Purpose & Scope
Public commercial marketing website for **Axinix Technologies** (`www.axinixtechnologies.com`), built as a standalone React 19 + Vite 6 + Tailwind v4 SPA with static headless-CDP prerendering (`External/scripts/prerender.mjs`).

## 2. Theme-Aware Semantic Token System (`External/src/index.css`)
- **Light (`:root`) & Dark (`[data-theme="dark"]`)**:
  - Surfaces: `--surface-canvas`, `--surface-subtle`, `--surface-elevated`
  - Ink: `--ink-primary`, `--ink-secondary`, `--ink-tertiary`
  - Structure: `--rule-hairline`
  - Primary Contrasting Accent: `--accent-primary` (`#0E77C6` light / `#22D3EE` dark) + `--accent-contrast-ink`
  - Minimal Energetic Script Accent: `--accent-script` (`#FF5A1F` reserved strictly for oversized lightweight sans-script phrases)
- Zero unnecessary neon box-shadow/glow halos across UI controls.

## 3. Monolithic Storytelling Landing Page (`External/src/pages/index.jsx`)

| Section / File | Narrative Role | Key Contracts |
|---|---|---|
| `External/src/components/Navbar.jsx` | Floating `AXINIX` wordmark + **Bottom Click-to-Reveal Origin-Aware Navigation Capsule** (`isHome`) | Theme-aware tokens; appears after `axinix:hero-revealed` (~920ms); single `backdrop-blur-md` surface; expands upward symmetrically on click |
| `External/src/components/home/HeroDecisionsSection.jsx` (`#hero` + `#proof`) | **1. Unified Monolithic Hero + Production Results** | Architectural `"LESS GUESSING"` condensed display headline sandwiched between `/images/hero-angular-building.jpg` (sky/back) and `/images/hero-angular-building-Photoroom.png` (foreground cutout rising bottom-to-top with ambient shadow lighting), bottom-left dark CTA block (`Book a demo`), and seamless transition into verified retail results (`#proof`) |
| `External/src/components/home/ProblemCostSection.jsx` (`#problem`) | **2. Problem Statement & Real Cost** | Pure editorial hairline ledger (`divide-y`), zero cards, theme-aware tokens |
| `External/src/components/home/ProductsStackSection.jsx` (`#products`) | **3. 2:6 Asymmetric 3D Stacked Product Deck** | Left 2 cols (`~25%`) title + 4-item rail; right 6 cols (`~75%`) almost-full-viewport cascading skewed parallelogram deck matching `Desktop - 3`; click/tap/drag peels the upper card away to reveal the next product |
| `External/src/components/home/SolutionFeaturesSection.jsx` (`#features`) | **4. 6 Core Capabilities** | Pure horizontal hairline rows pairing Feature + Benefit + live interactive modular pricing toggle (`₹/mo`); zero cards |
| `External/src/components/home/HowItWorksSection.jsx` (`#how-it-works`) | **5. 3-Step Rollout** | Pure open 3-column timeline separated by top hairlines; zero cards |
| `External/src/components/home/LandingFaqSection.jsx` (`#faq`) | **6. Buyer FAQs** | Accessible disclosure accordion separated by hairlines |
| `External/src/components/home/FinalCtaSection.jsx` (`#cta`) | **7. Final Benefit-Driven CTA** | Full-width unboxed band + single `Book a 20-minute demo` button |

## 4. Verification & SEO Gates (`External/tests/`)
- `tests/hero-hygiene.test.mjs`, `tests/poc-timeline.test.mjs`, `tests/contact-form.test.mjs`, and `tests/seo.test.mjs` (`15/15` passing across `51` static prerendered routes).
