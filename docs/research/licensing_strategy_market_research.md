# Workhub ERP (Tracker-v2) — Commercial Licensing & Pricing Blueprint (v3)

> **Prepared:** December 2026 | **Geography:** India-First (INR, excl. 18% GST) | **Corporate Alignment:** `AXN-CORP-PORTFOLIO-2026` (8 Founding Partners, 50/50 Two-Pool Profit Model)  
> **Repo Reference:** `backend/control_plane/registry.py`, `backend/control_plane/management/commands/seed_workhub_modules.py`, `backend/billing/models.py`

---

## 1. Executive Summary & Architectural Rules

1. **Workhub's Strategic Role `[Fact]`:** Workhub is Axinix Technologies' **primary profit-engine SaaS**, built over **1 year (~1,095 hours @ 3+ hrs/day)** by Arunbharathi and licensed perpetually to Axinix with zero separate IP royalty (`AXN-CORP-PORTFOLIO-2026 §8.2`).
2. **Why 25-Employee Base Slab (No 1-User Licensing) `[Fact/Estimate]`:** Because `tracker-v2` provisions an **isolated MySQL database (`tracker_<subdomain>`)** and **isolated S3 storage (`tenants/<tenant_id>/`)** per tenant, every active tenant carries a **~₹1,200/month** infrastructure + maintenance floor. Setting **25 employees as the minimum base slab** (+ per-extra-employee rate) guarantees **50%–80%+ net profit margins** across tiers.
3. **Per-Module Feature Tiers `[Fact]`:** Rather than forcing one tier across all modules, **every module has its own tier table** (`Standard → Professional → Scale → Growth → Customization`). Clients can subscribe to **1 module**, **2-module combos**, or **3+ module combos** at the exact tier depth they need. *(Note: `hr` + `recruitment` are merged into `hr_recruitment`; `crm` + `billing` are merged into `crm_billing`; and ticketing is offered as `tickets_internal`, `tickets_external`, or `tickets_combined`.)*
4. **No Standalone Accounting Module `[Fact]`:** Workhub does **not** market a general Accounting / Tally-replacement module. `crm_billing` covers **Quote-to-Cash & Client Receivables** (`Quotation`, `QuotationRevision`, `OrderAcknowledgement`, `Invoice`, `Payment`, `PaymentJournal`, `ClientLedger`, `PeriodClosure`) — not statutory GSTR-1/2B/3B filing or general ledger accounting.
5. **AI Token Isolation `[Fact]`:** AI-driven `contributions` ingress (WhatsApp/Slack extraction) is **restricted to Axinix's internal default tenant** (`₹0` external LLM token cost on commercial client tenants).
6. **Cross-Product Attendance Hub `[Fact]`:** Workhub `attendance` integrates directly with **Textile ERP**, **Cafe ERP**, and **One School Teacher ERP**.

---

## 2. Cost Floor & Billing Cycle Rules

- **One-Time Tenant Setup Fee:** **₹4,999** *(covers isolated MySQL DB + S3 bucket + RBAC/policy setup + CSV dry-run import; ~₹2,500 labor → ~₹2,500 setup margin)*.
- **Days-Wise 3-Tier Billing Cycles (All `-99` Charm Pricing):**
  - **Monthly:** `1.00x` (30 days)
  - **6 Months Once:** `~10% off` (`Base × 6 × 0.90`, rounded to `-99`, 180 days)
  - **Yearly Once:** `~20% off` (`Base × 12 × 0.80`, rounded to `-99`, 365 days)
- **Monthly Cost Floor (Infra + Amortized DevOps/QA/Support):**
  - **Standard:** ₹1,200/mo *(₹1,100 for `feed`)* · **Professional:** ₹1,350/mo *(₹1,250 for `feed`)* · **Scale:** ₹1,550/mo · **Growth:** ₹1,800/mo.
- **Year-1 Net Profit Formula (Yearly Plan):** `(Yearly Price + ₹4,999 Setup) − (Monthly Cost Floor × 12) − ₹2,500 Setup Labor`, divided by **8 Partners**.

---

## 3. Per-Module Licensing & Pricing Tables (10 Unified Commercial Modules)

### 3.1 `attendance` — Attendance & Leave Management
*Market Anchor: Zoho People Pro ₹2,400/mo (25 emp) · greytHR Growth ₹4,495/mo (50 emp)*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹55/emp)* | Web/mobile check-in/out, basic leave requests, holiday calendar, 15 GB S3 | ₹4,999 | **₹2,799** | **₹15,099** | **₹26,799** | ₹1,200/mo | **46% – 57%** | **₹14,898** *(₹1,862/partner)* |
| **Professional** | Up to **25** *(+ ₹75/emp)* | + Shift rosters, WFH, punch regularization, multi-tier leave approvals, 25 GB S3 | ₹4,999 | **₹3,899** | **₹20,999** | **₹37,399** | ₹1,350/mo | **57% – 65%** | **₹23,698** *(₹2,962/partner)* |
| **Scale** | Up to **25** *(+ ₹100/emp)* | + Overtime rules, comp-off, holiday overrides, monthly permission quotas, 50 GB S3 | ₹4,999 | **₹4,999** | **₹26,999** | **₹47,999** | ₹1,550/mo | **61% – 69%** | **₹31,898** *(₹3,987/partner)* |
| **Growth** | Up to **25** *(+ ₹125/emp)* | + Biometric sync, geo-fencing, multi-branch attendance analytics, 100 GB S3 | ₹4,999 | **₹6,499** | **₹35,099** | **₹62,399** | ₹1,800/mo | **65% – 72%** | **₹43,298** *(₹5,412/partner)* |
| **Customization** | **Custom** | Custom shift/OT formulas, Textile/Cafe/One School ERP connector, dedicated SLA | Custom | Custom | Custom | Custom | Custom | **≥65%** | Custom Quote |

---

### 3.2 `payroll` — Payroll & Compensation *(Prerequisite: `attendance`)*
*Market Anchor: Zoho Payroll ₹1,000–₹4,000/mo · RazorpayX ₹3,499–₹6,499/mo · Keka ₹9,999/mo*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹75/emp)* | Basic salary structures, digital payslips, employee self-service view, 15 GB S3 | ₹4,999 | **₹3,499** | **₹18,899** | **₹33,599** | ₹1,200/mo | **57% – 66%** | **₹21,698** *(₹2,712/partner)* |
| **Professional** | Up to **25** *(+ ₹105/emp)* | + Draft-to-Paid batch payroll runs, expense reimbursement claims + receipts, 25 GB S3 | ₹4,999 | **₹4,899** | **₹26,499** | **₹46,999** | ₹1,350/mo | **66% – 72%** | **₹33,298** *(₹4,162/partner)* |
| **Scale** | Up to **25** *(+ ₹135/emp)* | + Multi-component salary versioning, statutory PF/ESI/PT/TDS exports, 50 GB S3 | ₹4,999 | **₹6,299** | **₹33,999** | **₹60,499** | ₹1,550/mo | **69% – 75%** | **₹44,398** *(₹5,550/partner)* |
| **Growth** | Up to **25** *(+ ₹170/emp)* | + Department cost analytics, multi-cycle payroll comparisons, 100 GB S3 | ₹4,999 | **₹7,999** | **₹43,199** | **₹76,799** | ₹1,800/mo | **72% – 77%** | **₹57,698** *(₹7,212/partner)* |
| **Customization** | **Custom** | Bank direct-payout API, custom statutory/multi-entity payroll rules | Custom | Custom | Custom | Custom | Custom | **≥70%** | Custom Quote |

---

### 3.3 `hr_recruitment` — HRMS, Recruitment & Onboarding *(Unified Module)*
*Market Anchor: Zoho People Essential ₹1,200/mo (25 emp) · greytHR Essential ₹2,495/mo (50 emp) · Zoho Recruit ₹1,250/recruiter/mo*  
*Pricing Rationale: Merged `hr` + `recruitment` into one module. Recruitment is used episodically by 1–2 HR admins in a 25-person firm, so bundling it with everyday HR dossiers keeps pricing fair and removes prerequisite friction.*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹55/emp)* | Employee master dossiers, org chart, self-service + basic job openings & Kanban applicant pipeline (`APP-`), 15 GB S3 | ₹4,999 | **₹2,999** | **₹16,199** | **₹28,799** | ₹1,200/mo | **50% – 60%** | **₹16,898** *(₹2,112/partner)* |
| **Professional** | Up to **25** *(+ ₹75/emp)* | + Document vault (Aadhaar/PAN/Passport + expiry alerts) + standardized interview scorecards, rubrics & offer letters, 25 GB S3 | ₹4,999 | **₹4,199** | **₹22,699** | **₹40,299** | ₹1,350/mo | **60% – 68%** | **₹26,598** *(₹3,325/partner)* |
| **Scale** | Up to **25** *(+ ₹100/emp)* | + 1-click candidate-to-employee conversion, onboarding checklists + lifecycle history (promotions/transfers) & HR policies, 50 GB S3 | ₹4,999 | **₹5,499** | **₹29,699** | **₹52,799** | ₹1,550/mo | **65% – 72%** | **₹36,698** *(₹4,587/partner)* |
| **Growth** | Up to **25** *(+ ₹125/emp)* | + Hiring funnel & onboarding SLA analytics + policy read-acknowledgment tracking, user UI overrides & compliance analytics, 100 GB S3 | ₹4,999 | **₹6,999** | **₹37,799** | **₹67,199** | ₹1,800/mo | **68% – 74%** | **₹48,098** *(₹6,012/partner)* |
| **Customization** | **Custom** | White-label career portal, external job-board sync, multi-entity HR governance | Custom | Custom | Custom | Custom | Custom | **≥65%** | Custom Quote |

---

### 3.4 `tasks` — Tasks & Project Sprints
*Market Anchor: Zoho Projects Premium ₹7,000/mo (25 emp) · ClickUp ₹15,000/mo (25 emp)*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹110/emp)* | Add tasks, assignees, Kanban & list views, subtasks, checklists, 15 GB S3 | ₹4,999 | **₹3,999** | **₹21,599** | **₹38,399** | ₹1,200/mo | **62% – 70%** | **₹26,498** *(₹3,312/partner)* |
| **Professional** | Up to **25** *(+ ₹150/emp)* | + **Start timer & track hours**, daily activity logs, sprint cycles, 25 GB S3 | ₹4,999 | **₹5,499** | **₹29,699** | **₹52,799** | ₹1,350/mo | **69% – 75%** | **₹39,098** *(₹4,887/partner)* |
| **Scale** | Up to **25** *(+ ₹195/emp)* | + **Gantt chart**, milestones, task queues, immutable ticket snapshots, 50 GB S3 | ₹4,999 | **₹7,199** | **₹38,899** | **₹69,099** | ₹1,550/mo | **73% – 78%** | **₹52,998** *(₹6,625/partner)* |
| **Growth** | Up to **25** *(+ ₹250/emp)* | + **Full velocity & productivity analytics**, cross-project dependencies, 100 GB S3 | ₹4,999 | **₹8,999** | **₹48,599** | **₹86,399** | ₹1,800/mo | **75% – 80%** | **₹67,298** *(₹8,412/partner)* |
| **Customization** | **Custom** | Custom task workflows, custom fields, external API/webhooks | Custom | Custom | Custom | Custom | Custom | **≥75%** | Custom Quote |

---

### 3.5 `tickets_internal` — Internal Helpdesk & Ops Support
*Market Anchor: Internal IT/HR Service Desk add-ons · Built for employee-to-employee IT, HR & Admin requests*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹75/emp)* | Internal employee ticket queue, IT/HR/Admin categories, basic status tracking, 15 GB S3 | ₹4,999 | **₹2,999** | **₹16,199** | **₹28,799** | ₹1,200/mo | **50% – 60%** | **₹16,898** *(₹2,112/partner)* |
| **Professional** | Up to **25** *(+ ₹105/emp)* | + Internal SLA timers, escalation alerts, department routing, 25 GB S3 | ₹4,999 | **₹4,199** | **₹22,699** | **₹40,299** | ₹1,350/mo | **60% – 68%** | **₹26,598** *(₹3,325/partner)* |
| **Scale** | Up to **25** *(+ ₹140/emp)* | + Ticket-to-Task conversion, asset-linked IT tickets, audit history, 50 GB S3 | ₹4,999 | **₹5,499** | **₹29,699** | **₹52,799** | ₹1,550/mo | **65% – 72%** | **₹36,698** *(₹4,587/partner)* |
| **Growth** | Up to **25** *(+ ₹180/emp)* | + Department resolution analytics, recurring issue trends, 100 GB S3 | ₹4,999 | **₹6,999** | **₹37,799** | **₹67,199** | ₹1,800/mo | **68% – 74%** | **₹48,098** *(₹6,012/partner)* |
| **Customization** | **Custom** | Custom internal approval/SLA matrices, webhook triggers | Custom | Custom | Custom | Custom | Custom | **≥65%** | Custom Quote |

---

### 3.6 `tickets_external` — External Customer Support & Service Desk
*Market Anchor: Zoho Desk ₹10,500–₹20,000/mo (25 agents) · Freshdesk ₹37,475/mo (25 agents)*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹125/emp)* | Shared customer inbox, priority queues, client portal access, 15 GB S3 | ₹4,999 | **₹4,499** | **₹24,299** | **₹43,199** | ₹1,200/mo | **67% – 73%** | **₹31,298** *(₹3,912/partner)* |
| **Professional** | Up to **25** *(+ ₹175/emp)* | + Customer SLA timers, escalation alerts, internal notes vs public replies, 25 GB S3 | ₹4,999 | **₹6,299** | **₹33,999** | **₹60,499** | ₹1,350/mo | **73% – 79%** | **₹46,798** *(₹5,850/partner)* |
| **Scale** | Up to **25** *(+ ₹225/emp)* | + Ticket-to-Task conversion, CSAT ratings, full customer audit history, 50 GB S3 | ₹4,999 | **₹7,999** | **₹43,199** | **₹76,799** | ₹1,550/mo | **76% – 81%** | **₹60,698** *(₹7,587/partner)* |
| **Growth** | Up to **25** *(+ ₹285/emp)* | + Client SLA analytics, multi-brand support portals, 100 GB S3 | ₹4,999 | **₹9,999** | **₹53,999** | **₹95,999** | ₹1,800/mo | **78% – 82%** | **₹76,898** *(₹9,612/partner)* |
| **Customization** | **Custom** | Custom SLA matrices, email piping, external CRM/webhook triggers | Custom | Custom | Custom | Custom | Custom | **≥75%** | Custom Quote |

---

### 3.7 `tickets_combined` — Unified Internal + External Support *(15% Bundle Discount)*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹170/emp)* | Full `tickets_internal` + `tickets_external` Standard features, 15 GB S3 | ₹4,999 | **₹6,399** | **₹34,599** | **₹61,199** | ₹1,200/mo | **76% – 81%** | **₹49,298** *(₹6,162/partner)* |
| **Professional** | Up to **25** *(+ ₹240/emp)* | + Internal & External SLAs, escalations, department routing, 25 GB S3 | ₹4,999 | **₹8,899** | **₹48,099** | **₹85,699** | ₹1,350/mo | **81% – 85%** | **₹71,998** *(₹9,000/partner)* |
| **Scale** | Up to **25** *(+ ₹310/emp)* | + Ticket-to-Task, asset-linked IT tickets, CSAT, full audit history, 50 GB S3 | ₹4,999 | **₹11,499** | **₹61,899** | **₹1,10,199** | ₹1,550/mo | **83% – 87%** | **₹94,098** *(₹11,762/partner)* |
| **Growth** | Up to **25** *(+ ₹395/emp)* | + Unified Internal + External SLA analytics, multi-brand portals, 100 GB S3 | ₹4,999 | **₹14,499** | **₹78,099** | **₹1,38,699** | ₹1,800/mo | **84% – 88%** | **₹1,19,598** *(₹14,950/partner)* |
| **Customization** | **Custom** | Custom unified SLA & routing rules across internal & client portals | Custom | Custom | Custom | Custom | Custom | **≥80%** | Custom Quote |

---

### 3.8 `crm_billing` — CRM & Client Invoicing (Quote-to-Cash) *(Unified Module)*
*Market Anchor: Zoho CRM ₹20,000/mo + Zoho Books ₹749–₹2,999/mo · Freshsales ₹18,725/mo*  
*Scope Note: Merged `crm` + `billing` into one Quote-to-Cash module (Leads → Opportunities → Quotations → Contracts/OA → AR Invoices → Payments → Client Ledger). Not general accounting.*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹200/emp)* | Contacts, lead capture, single pipeline + basic quotations (`QUO-`) & AR invoices (`INV-`), 15 GB S3 | ₹4,999 | **₹6,999** | **₹37,799** | **₹67,199** | ₹1,200/mo | **78% – 83%** | **₹55,298** *(₹6,912/partner)* |
| **Professional** | Up to **25** *(+ ₹280/emp)* | + Multi-stage deals, meetings, activity logs + immutable quote revisions, Order Acknowledgements (`OA-`), receipts, 25 GB S3 | ₹4,999 | **₹9,799** | **₹52,899** | **₹94,099** | ₹1,350/mo | **83% – 86%** | **₹80,398** *(₹10,050/partner)* |
| **Scale** | Up to **25** *(+ ₹360/emp)* | + Lead scoring, rep routing, 1-click CRM-to-Quote conversion + payment journals (`REC-`), overdue reminders, 50 GB S3 | ₹4,999 | **₹12,599** | **₹67,999** | **₹1,20,999** | ₹1,550/mo | **85% – 88%** | **₹1,04,898** *(₹13,112/partner)* |
| **Growth** | Up to **25** *(+ ₹460/emp)* | + Sales forecasting, win/loss analytics + double-entry `ClientLedger`, `PeriodClosure` locks, receivables analytics, 100 GB S3 | ₹4,999 | **₹15,999** | **₹86,399** | **₹1,53,599** | ₹1,800/mo | **86% – 89%** | **₹1,34,498** *(₹16,812/partner)* |
| **Customization** | **Custom** | Territory rules, multi-GSTIN, payment gateway webhooks, custom objects/API | Custom | Custom | Custom | Custom | Custom | **≥80%** | Custom Quote |

---

### 3.9 `assets` — Enterprise Asset Management
*Market Anchor: Snipe-IT Cloud ₹3,350/mo flat · Asset Panda ₹21,000+/mo*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹50/emp)* | Hardware/asset registry, QR/barcode tags, employee allocation log, 15 GB S3 | ₹4,999 | **₹2,699** | **₹14,599** | **₹25,899** | ₹1,200/mo | **44% – 56%** | **₹13,998** *(₹1,750/partner)* |
| **Professional** | Up to **25** *(+ ₹70/emp)* | + Check-out/return audit trail, warranty/AMC alerts, repair logs, 25 GB S3 | ₹4,999 | **₹3,799** | **₹20,499** | **₹36,499** | ₹1,350/mo | **56% – 64%** | **₹22,798** *(₹2,850/partner)* |
| **Scale** | Up to **25** *(+ ₹90/emp)* | + Straight-line/WDV depreciation, `AssetInvoice` & `AssetPayment`, stock ledger, 50 GB S3 | ₹4,999 | **₹4,899** | **₹26,499** | **₹46,999** | ₹1,550/mo | **60% – 68%** | **₹30,898** *(₹3,862/partner)* |
| **Customization** | **Custom** | Multi-warehouse inventory, barcode scanner sync, accounting integration | Custom | Custom | Custom | Custom | Custom | **≥65%** | Custom Quote |

---

### 3.10 `feed` — Internal Feed & Team Channels
*Market Anchor: Zoho Cliq Pro ₹2,250/mo (25 users) · Slack Pro ₹6,131/mo (25 users)*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹40/emp)* | Company broadcast feed, department channels, media sharing, 15 GB S3 | ₹4,999 | **₹2,299** | **₹12,399** | **₹21,999** | ₹1,100/mo | **40% – 52%** | **₹11,298** *(₹1,412/partner)* |
| **Professional** | Up to **25** *(+ ₹55/emp)* | + Moderation controls, pinned notices, read receipts, recognition badges, 30 GB S3 | ₹4,999 | **₹3,199** | **₹17,299** | **₹30,699** | ₹1,250/mo | **51% – 61%** | **₹18,198** *(₹2,275/partner)* |
| **Customization** | **Custom** | Custom retention/DLP policies, external webhook bots | Custom | Custom | Custom | Custom | Custom | **≥60%** | Custom Quote |

---

### 3.11 `contributions` — Work Contributions & Shareholder Equity
*AI Note: AI WhatsApp/Slack status extraction is enabled **only for Axinix's internal default tenant** (`₹0` AI token cost for client tenants).*

| Tier | Employee Limit *(+ Extra Emp)* | Included Features & S3 Quota | Setup | Monthly | 6 Months *(~10% off)* | Yearly *(~20% off)* | Cost Floor | Net Margin *(Yr / Mo)* | Year-1 Net Profit *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|---|---|
| **Standard** | Up to **25** *(+ ₹80/emp)* | Daily work status log, manual contribution entries, category tracking, 15 GB S3 | ₹4,999 | **₹3,499** | **₹18,899** | **₹33,599** | ₹1,200/mo | **57% – 66%** | **₹21,698** *(₹2,712/partner)* |
| **Professional** | Up to **25** *(+ ₹110/emp)* | + Deterministic 6-factor quality weighting (Effort, Skill, Deliverable, etc.), 25 GB S3 | ₹4,999 | **₹4,899** | **₹26,499** | **₹46,999** | ₹1,350/mo | **66% – 72%** | **₹33,298** *(₹4,162/partner)* |
| **Scale** | Up to **25** *(+ ₹145/emp)* | + Stalled activity follow-up radar (>48h), 3-way comparative matrix, 50 GB S3 | ₹4,999 | **₹6,299** | **₹33,999** | **₹60,499** | ₹1,550/mo | **69% – 75%** | **₹44,398** *(₹5,550/partner)* |
| **Growth** | Up to **25** *(+ ₹185/emp)* | + Shareholder dividend & profit pool payout simulator, CSV/PDF ledger, 100 GB S3 | ₹4,999 | **₹7,999** | **₹43,199** | **₹76,799** | ₹1,800/mo | **72% – 77%** | **₹57,698** *(₹7,212/partner)* |
| **Customization** | **Custom** | Custom weighting factors, custom equity/pool formulas, optional client-funded AI | Custom | Custom | Custom | Custom | Custom | **≥70%** | Custom Quote |

---

## 4. Combination Licensing (2-Module & 3+ Module Bundles, 25-Employee Base)

> Clients can mix any modules at their chosen tier. Because all modules share **one tenant MySQL DB + S3 bucket**, bundle discounts yield **68%–90% net profit margins**.

### 4.1 Two-Module Combinations (**~12% Bundle Discount**)
| Bundle | Modules *(Prerequisites Enforced)* | Standalone Yearly *(Std)* | **Monthly** | **6 Months** | **Yearly** | Net Margin | **Year-1 Net Profit** *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|
| **People Core** | `hr_recruitment` + `attendance` | ₹55,598 | **₹5,099/mo** | **₹27,499** | **₹48,899** | **71% – 76%** | ₹36,998 *(₹4,625/partner)* |
| **Pay & Time** | `attendance` + `payroll` | ₹60,398 | **₹5,499/mo** | **₹29,899** | **₹53,199** | **73% – 78%** | ₹41,298 *(₹5,162/partner)* |
| **Delivery & Support** | `tasks` + `tickets_external` | ₹81,598 | **₹7,499/mo** | **₹40,399** | **₹71,799** | **80% – 84%** | ₹59,898 *(₹7,487/partner)* |
| **Tickets Combined** | `tickets_internal` + `tickets_external` | ₹71,998 | **₹6,399/mo** | **₹34,599** | **₹61,199** | **76% – 81%** | ₹49,298 *(₹6,162/partner)* |

### 4.2 Three or More Module Combinations (**18%–28% Bundle Discount**)
| Bundle | Modules Included | Discount | **Monthly** | **6 Months** | **Yearly** | Net Margin | **Year-1 Net Profit** *(÷8 Partners)* |
|---|---|---|---|---|---|---|---|
| **3-Module HRMS Core** | `hr_recruitment` + `attendance` + `payroll` | **18% off** | **₹8,099/mo** | **₹43,699** | **₹73,099** | **80% – 84%** | ₹61,198 *(₹7,650/partner)* |
| **Revenue & Support** | `crm_billing` + `tickets_external` + `tasks` | **18% off** | **₹12,699/mo** | **₹68,599** | **₹1,21,999** | **88% – 90%** | ₹1,10,098 *(₹13,762/partner)* |
| **4-Module Service Ops** | `tasks` + `tickets_combined` + `contributions` + `feed` | **20% off** | **₹12,899/mo** | **₹69,799** | **₹1,23,999** | **88% – 90%** | ₹1,12,098 *(₹14,012/partner)* |
| **Full Suite (All Modules)** | All Workhub Modules *(Standard)* | **28% off** | **₹25,399/mo** | **₹1,37,299** | **₹2,43,999** | **90%+** | ₹2,29,098+ *(₹28,637+/partner)* |

---

## 5. Cross-Product Attendance Hub Integration Pricing

- **Textile ERP / Cafe ERP / One School Teacher ERP Connector:** Existing Axinix tenants adding Workhub `attendance` (25-staff base) receive a **20% Cross-Product Connector Discount** → **₹2,199/mo** (Monthly) or **₹21,499/yr** (Yearly), with **₹0 extra Setup Fee**.

---

## 6. Next Steps for Discussion

1. Review each module's **25-employee base price** and **extra-employee rate** above.
2. Confirm if **Customization** tier should allow *cherry-picking specific sub-features* (e.g., only Gantt from `tasks` + only Payslips from `payroll`).
3. Once signed off, design the `control_plane` schema (`ModuleTier`, `BillingCycle`, `BundleRule`, `TenantModuleSubscription`) to enforce per-module tiers in `PolicyEngine` + `populateHelper`.
