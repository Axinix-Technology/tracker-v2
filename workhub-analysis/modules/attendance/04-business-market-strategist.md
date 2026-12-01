# Attendance Module — Role 4: Business & Market Strategist

**Module:** `attendance`  
**Role:** Business & Market Strategist (*Who needs it, who pays, and why not the incumbent?*)  
**Date:** 2026-12-01  
**Confidence:** Medium (competitor pricing/features verified via web search `[M]` on 2026-12-01; Workhub catalog verified `[V]`; commercial pricing currency, customer feedback, and sales pipeline data `Not verified — additional investigation required`)

---

## 1. Job-to-be-Done & Market Alternatives

- **Job-to-be-Done**: Capture daily employee presence, shifts, and leave/WFH exceptions accurately so managers have real-time visibility and HR/Finance can run error-free payroll. `[D] docs/WORKHUB_ERP_MASTER_USER_MANUAL.md:107-121`
- **Categories of Alternatives**:
  1. **Manual / Spreadsheets**: Excel muster rolls + WhatsApp/email leave approvals.
  2. **Dedicated Single-Purpose Tools**: Biometric hardware software (eSSL/ZKTeco), Clockify/Jibble.
  3. **Integrated HRMS Platforms**: Zoho People, greytHR, Keka HR. `[M]`

---

## 2. Ideal Customer Profile (ICP)

### Facts `[V]` `[D]` `[M]`
- `backend/attendance/models.py` includes Indian/APAC SMB-oriented concepts such as `CompOffRequest`, `PermissionBalance`/`PermissionTransaction` (monthly short-duration permissions like 2h/month), `WFHRequest`, and `HolidayOverride`. `[V]`
- `seed_workhub_modules.py:20` sets `price_per_user_monthly = Decimal("25.00")` (currency unit not specified on `Module` model; `Not verified — additional investigation required`).

### Interpretations `[I]` (4-Population Separation)
1. **Could find it useful**: Any 10–500 person organization tracking daily attendance, leaves, and shifts.
2. **Genuinely needs it**: 20–250 person Indian/APAC SMBs (IT services, agencies, retail/operations) currently reconciling WhatsApp leave requests and Excel sheets before payroll.
3. **Willing to pay for it**: Organizations experiencing payroll errors, leave disputes, or shift-scheduling overhead — **provided** Attendance actually enforces policies and feeds Payroll cleanly.
4. **Realistically reachable by Axinix**: Existing Axinix ERP/CRM/Tasks clients or regional SMBs reached via direct founder/sales-led onboarding (`Not verified — additional investigation required` — no sales channel/GTM docs in repo).

---

## 3. Competitor Comparison `[M]`

*All competitor data sourced via web search on 2026-12-01; note that source URLs are search redirects and currency/tier details are subject to vendor updates.*

| Dimension | Workhub Attendance (`[V]`) | Zoho People — Professional (`[M]`) | greytHR — Growth (`[M]`) | Keka HR — Strength (`[M]`) |
|---|---|---|---|---|
| **Target Customer** | Modular ERP buyers / SMBs | Global & Indian SMBs | Compliance-first Indian SMBs | Mid-market experience-focused teams |
| **Pricing** | `25.00`/user/mo (`seed_workhub_modules.py:20`, currency unverified) | $2.00–$2.50/user/mo (₹96–₹120/user/mo) `[M]` | ₹4,495/mo (up to 50 emp) + ₹85/emp/mo `[M]` | ₹12,999/mo (up to 100 emp) + ₹120/emp/mo `[M]` |
| **Core Attendance & Leave** | Daily punch, Leave, Regularization, WFH, Comp-Off, Permissions (policy hooks unwired `[V]`) | Web/mobile punch, Shifts, Overtime, Regularization, Leave `[M]` | Leave policies, accruals, Comp-Off, Shifts, Overtime `[M]` | Gamified attendance, multi-level leave, shifts, permissions `[M]` |
| **Biometrics & Geofencing** | **Advertised in catalog, NOT built in code** (`F-ATT-005`) `[V]` | **Built-in** (IP/Geofencing + Biometric integrations) `[M]` | **Built-in / Add-on** (Biometrics + GeoMark+ / Visage) `[M]` | **Built-in** (GPS/selfie clock-in, geofencing) `[M]` |
| **Payroll Integration** | **Not wired** (`Payroll` has `leave_days` field, no ORM sync) `[V]` | Separate Zoho Payroll add-on / People Plus bundle `[M]` | Native payroll-first engine `[M]` | Native payroll automation `[M]` |

---

## 4. Differentiation Assessment

| Claimed Advantage (`seed_workhub_modules.py`, `seed_website_data.py`) | Classification | Rationale & Evidence |
|---|---|---|
| **Biometric hardware & cloud fingerprint sync** | **Marketing claim without evidence** | Advertised in `seed_workhub_modules.py:23`, absent from `backend/attendance/`. `[V]` |
| **Geofenced mobile punch with live selfie verification** | **Marketing claim without evidence** | Advertised in `seed_workhub_modules.py:24`, absent from `backend/attendance/`. `[V]` |
| **Flexible shift rosters, overtime & multi-tier leave workflows** | **Standard market expectation** (currently incomplete) | Zoho People, greytHR, and Keka all offer this; Workhub's `AttendancePolicy`/`Shift` are not yet wired in `services.py`. `[V]` `[M]` |
| **Monthly short-duration permission quota (`PermissionBalance`)** | **Incremental improvement** | Useful for regional SMBs, though competitors like Keka also support permissions. `[V]` `[M]` |
| **Modular à-la-carte purchasing (buy Attendance without HR/Payroll)** | **Incremental improvement** (currently blocked by UI coupling) | Zoho People separates Payroll too, and Workhub's `/attendance/` UI currently leaks into `payroll` and `tasks` (`F-ATT-003`). `[V]` `[M]` |

---

## 5. Commercial Viability & Hypotheses

### Facts `[V]` `[M]`
- Zoho People Professional delivers working attendance, shifts, geofencing, and biometrics for **₹96–₹120/user/month ($2.00–$2.50)** `[M]`.
- Workhub Attendance currently lacks working backend policy enforcement (`F-ATT-004`), balance checks (`F-ATT-006`), geofencing/biometrics (`F-ATT-005`), and clean standalone UI boundaries (`F-ATT-003`). `[V]`

### Hypotheses `[H]`
- `[H]` **Pricing Hypothesis**: If `Decimal("25.00")` in `seed_workhub_modules.py:20` represents **₹25/user/month**, Workhub can compete aggressively on price for cost-sensitive Indian SMBs once core bugs (`F-ATT-001`–`F-ATT-006`) are fixed. If it represents **$25/user/month**, it is ~10× more expensive than Zoho People Professional and commercially unviable.
  - *How to test*: Confirm currency in `WorkhubModuleCalculator.jsx` / commercial pricing sheet with product owner.
- `[H]` **Adoption Hypothesis**: Workhub Attendance is strongest as an **integrated platform wedge** (bundled with Tasks/HR/Payroll for existing Workhub clients) rather than a standalone HR point solution against greytHR/Keka, until Payroll sync and Geofencing/Biometrics are implemented.
  - *How to test*: Track win/loss reasons on standalone Attendance vs. multi-module ERP deals over 1 quarter.

---

## 6. Findings (Role 4 — Business & Market Strategist)

### F-ATT-010: Ambiguous Pricing Currency & Uncompetitive Feature-to-Price Ratio vs. Incumbents
Category: Commercial weakness        Priority: P1
1. Discovered: `seed_workhub_modules.py:20` sets `price_per_user_monthly = Decimal("25.00")` with no currency metadata, while incumbents (Zoho People Professional at $2.00–$2.50 / ₹96–₹120, greytHR Growth at ₹85–₹90) already ship working geofencing, biometrics, and payroll sync.
2. Why it is a problem: Unclear currency risks mispricing; even at ₹25/user/mo, missing core parity (geofencing, policy enforcement, payroll sync) creates high churn risk after initial purchase.
3. Who is affected: Sales, founders, and prospective buyers.
4. If unresolved: Lost deals to Zoho/greytHR/Keka or failed trials.
5. Evidence: `[V] backend/control_plane/management/commands/seed_workhub_modules.py:20-24`, `[M] Zoho People / greytHR / Keka pricing (2026-12-01)`
6. Recommended solution: Explicit currency on `Module`, align catalog copy to actual shipped features, and prioritize `F-ATT-001`–`F-ATT-006` before standalone commercial push.
7. Expected impact: Credible positioning and reduced trial churn.
8. Implementation complexity: S (pricing metadata/copy) + L (feature parity).
9. Priority rationale: P1 — directly governs commercial viability.
Status: open
