# WorkHub ERP (`tracker-v2`) — MiroFish Commercial, Pricing & Readiness Simulation Seed

> **Geography:** India-First (INR, excl. 18% GST) | **Architecture:** Multi-Tenant Isolated DB (`tracker_<subdomain>`) + S3 Prefix (`tenants/<tenant_id>/`)  
> **Sources:** `licensing_strategy_market_research.md` (Blueprint v3), `modular_saas_implementation_plan.md`, `workhub_modular_saas_readiness_audit.md`

---

## 1. Product & Strategic Positioning
**WorkHub** (by Axinix Technologies) is an event-driven, multi-tenant modular Business Operating Platform built over ~1,095 engineering hours across:
- **Web App (React)**, **Mobile App (Flutter)**, and **Backend API (Django + Axinix Core Populate Engine)**.
- **Tenant Isolation:** Each paying organization gets a dedicated MySQL schema (`tracker_<subdomain>`) and isolated S3 prefix (`tenants/<tenant_id>/`), creating a **₹1,200–₹1,800/month per-tenant infrastructure & support cost floor**.
- **Cross-Product Ecosystem Hub:** Designed to integrate directly as an Attendance Hub for Axinix vertical ERPs (**Textile ERP**, **Cafe ERP**, **One School Teacher ERP**).
- **Explicit Scope Boundaries:**
  - **No standalone Tally-replacement accounting:** `crm_billing` covers Quote-to-Cash & Receivables (`Quotation` → `OrderAcknowledgement` → `Invoice` → `Payment` → `ClientLedger`), not GSTR-1/2B/3B statutory filing.
  - **AI Token Isolation:** AI WhatsApp/Slack status extraction (`contributions`) is disabled on commercial client tenants (`₹0` LLM token burn) unless custom-funded.

---

## 2. Commercial Licensing & Pricing Model (Blueprint v3)
- **Minimum Base Slab:** **25 Employees** (no 1-user micro-licensing due to the ₹1,200/mo isolated-DB floor), plus per-extra-employee pricing (`>25`).
- **One-Time Setup Fee:** **₹4,999** (covers isolated MySQL DB, S3 prefix, RBAC policy setup, CSV import; waived to `₹0` for existing Axinix vertical ERP Hub connectors).
- **Billing Cycles:** Monthly (`1.00x`), 6-Month (`~10% off`), Yearly (`~20% off`).
- **5-Tier Structure per Module:** `Standard` (15 GB S3) → `Professional` (25 GB S3) → `Scale` (50 GB S3) → `Growth` (100 GB S3) → `Customization` (Growth + custom SLAs/connectors; no cherry-picking).

### Standalone Module Pricing (25-Employee Base, Monthly / Yearly, INR)
| Module | Standard (Mo / Yr) | Extra Emp (Std) | Growth (Mo / Yr) | Market Anchors |
|---|---|---|---|---|
| **`attendance`** (Attendance & Leave) | ₹2,799 / ₹26,799 | +₹55/emp | ₹6,499 / ₹62,399 | Zoho People Pro ₹2,400/mo (25 emp), greytHR ₹4,495/mo (50 emp) |
| **`payroll`** *(requires `attendance`)* | ₹3,499 / ₹33,599 | +₹75/emp | ₹7,999 / ₹76,799 | Zoho Payroll ₹1,000–₹4,000/mo, RazorpayX ₹3,499–₹6,499/mo, Keka ₹9,999/mo |
| **`hr_recruitment`** (Unified HR + ATS) | ₹2,999 / ₹28,799 | +₹55/emp | ₹6,999 / ₹67,199 | Zoho People ₹1,200/mo + Zoho Recruit ₹1,250/recruiter/mo |
| **`tasks`** (Tasks, Timers, Sprints) | ₹3,999 / ₹38,399 | +₹110/emp | ₹8,999 / ₹86,399 | Zoho Projects ₹7,000/mo (25 emp), ClickUp ₹15,000/mo (25 emp) |
| **`tickets_internal`** (IT/HR Helpdesk) | ₹2,999 / ₹28,799 | +₹75/emp | ₹6,999 / ₹67,199 | Internal service-desk add-ons |
| **`tickets_external`** (Client Support) | ₹4,499 / ₹43,199 | +₹125/emp | ₹9,999 / ₹95,999 | Zoho Desk ₹10,500–₹20,000/mo, Freshdesk ₹37,475/mo (25 agents) |
| **`tickets_combined`** (15% Bundle) | ₹6,399 / ₹61,199 | +₹170/emp | ₹14,499 / ₹1,38,699 | Unified internal + external support |
| **`crm_billing`** (CRM + Quote-to-Cash) | ₹6,999 / ₹67,199 | +₹200/emp | ₹15,999 / ₹1,53,599 | Zoho CRM ₹20,000/mo + Zoho Books ₹749–₹2,999/mo, Freshsales ₹18,725/mo |
| **`assets`** (Asset Lifecycle) | ₹2,699 / ₹25,899 | +₹50/emp | ₹4,899 / ₹46,999 *(Scale)* | Snipe-IT ₹3,350/mo flat, Asset Panda ₹21,000+/mo |
| **`contributions`** (Work Equity & MIS) | ₹3,499 / ₹33,599 | +₹80/emp | ₹7,999 / ₹76,799 | Custom ops/equity tracking |
| **`feed`** (Channels & Broadcasts) | ₹0 (Included Core) | — | — | Included in every subscription |

### Key Multi-Module Bundles (25-Employee Base)
- **People Core (`hr_recruitment` + `attendance`, 12% off):** ₹5,099/mo or ₹48,899/yr (+ ₹4,999 setup) — *71%–76% net margin*
- **Pay & Time (`attendance` + `payroll`, 12% off):** ₹5,499/mo or ₹53,199/yr — *73%–78% net margin*
- **3-Module HRMS Core (`hr_recruitment` + `attendance` + `payroll`, 18% off):** ₹8,099/mo or ₹73,099/yr — *80%–84% net margin*
- **Delivery & Support (`tasks` + `tickets_external`, 12% off):** ₹7,499/mo or ₹71,799/yr — *80%–84% net margin*
- **Revenue & Support (`crm_billing` + `tickets_external` + `tasks`, 18% off):** ₹12,699/mo or ₹1,21,999/yr — *88%–90% net margin*
- **Full Suite All Modules (28% off):** ₹25,399/mo or ₹2,43,999/yr — *90%+ net margin*
- **Cross-Product Attendance Hub Connector (20% off):** ₹2,199/mo or ₹21,499/yr with ₹0 setup fee for Textile/Cafe/School ERP clients.

---

## 3. Current Technical Readiness & Known Gaps (Verified Audit)
- **Current Launch Verdict:** **NO-GO for selling all 10 modules simultaneously**; **Conditional Go for Phase 1 (`attendance` + `hr_recruitment` / People Core bundle)** after closing P0 blockers.
- **Module Readiness Scores (out of 5):** `attendance` (3.5/5), `hr_recruitment` (3.5/5), `tasks` (3.0/5), `payroll` (3.0/5), `feed` (3.0/5), `contributions` (3.0/5), `crm_billing` (2.5/5), `assets` (2.5/5), `tickets_*` (2.0/5).
- **Key Blockers Identified in Audit:**
  1. **Unbuilt Growth/Scale Features:** `multi_branch_analytics` (`attendance` — note: `geo_fencing` strict block & self-service `biometric` API + `X-Integration-Key` webhook are now implemented; no vendor SDKs will be built), backend `gantt` & `velocity_analytics` (`tasks`), `lead_scoring` (`crm_billing`), `depreciation` engine (`assets`), `equity_simulator` (`contributions`), and `tickets_internal`/`external`/`combined` 3-SKU split.
  2. **Pricing & Billing Gaps:** `attendance` in `tier_catalog.py` already matches Blueprint v3 (`₹2,799` Standard / `₹6,499` Growth); automated proration, dunning, and seat-overage auto-billing are not built yet (manual billing for first ~20 tenants).
  3. **Tenancy & Guardrail Fixes Needed:** `ENABLE_TENANT` defaults to `False`, `navigation.py` leaks all 18 SuperAdmin sidebar items even when modules are off, and some Frontend/Mobile routes lack `<ModuleGuard>` fail-closed checks.
  4. **Phase 1 Go-to-Market Plan:** Land first with **`attendance` + `hr_recruitment` (People Core)** at Standard/Professional tiers (and Textile/Cafe/School Hub connector), then roll out `tasks` + `tickets` in Phase 2, and `payroll` + `crm_billing` + `assets` in Phase 3.

---

## 4. Core Questions for MiroFish Simulation
1. **Price & Slab Acceptance:** Will Indian SMBs (20–100 employees) accept a **25-employee minimum slab (₹2,799–₹5,099/mo) + ₹4,999 one-time setup fee** when competitors like Zoho People/Payroll and greytHR offer lower entry points or ₹0 setup fees?
2. **Phased Wedge vs. Full Suite:** Does launching Phase 1 (**People Core: `attendance` + `hr_recruitment`** + Cross-Product Hub) outperform pitching the full 10-module ERP upfront?
3. **Feature-Gate & Trust Risks:** How severely do missing Growth features (`biometric_sync`, `geo_fencing`, statutory PF/ESI/TDS automation) or no Tally-style accounting hurt conversion and churn?
4. **Competitive Response:** Where does WorkHub genuinely beat **Zoho One, Keka, greytHR, Odoo, and ClickUp**, and where does it lose?
