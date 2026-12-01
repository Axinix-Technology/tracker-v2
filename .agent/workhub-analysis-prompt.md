# Workhub Analysis — Reusable Prompt

Fill in the brackets, paste into your coding agent. Choose one role, two roles, or all roles depending on your token budget.

---

## 1. The Prompt

```
Use the workhub-product-intelligence skill.

Module: Attendance
Roles for this run: ALL
Output folder: workhub-analysis/modules/attendance/

Rules for this run:
1. Read workhub-analysis/ledger/ first. Skip anything already verified.
2. Do the access check for this module only. Tell me any missing evidence (screenshots, DB access, docs) before you start.
3. Identify this module's dependencies in both directions:
   - what it needs from other modules or platform services
   - what other modules need from it
   List them only. Do not analyze the other modules.
4. Perform ONLY the roles listed above, one at a time, in the order below.
   Stay inside each role. Do not drift into another role's job.
5. After each role: save its file, update the ledger, then continue to the next listed role.
6. Tag every important claim with its evidence. Where there is no proof, write:
   "Not verified — additional investigation required."
7. Keep facts, interpretations, hypotheses and recommendations separate.
8. If you are running low on context, stop at a clean role boundary, save everything, and tell me exactly where to resume.
9. End with: roles completed, roles pending, unverified items, evidence I must provide, and the next suggested run.
```

---

## 2. Role Blocks

Replace `[ROLE]` above with one or more of these names. Order of execution when several are chosen:
**Business → Architect → Dependency → UX → Market → Reviewer**

### Business (Business Analyst)
Output: `01-business.md`
- Why the module exists, the real problem, who has it, how they solve it today, cost of the problem.
- Responsibilities, user journeys, business rules, lifecycle states, exception handling.
- Responsibilities that belong elsewhere, and features that are not needed.

### Architect (Principal Software Architect)
Output: `02-architecture.md`
- Frontend and backend structure, DB models, API endpoints, services, background jobs, validation, transactions, audit trail, error handling.
- Permissions and multi-tenancy isolation.
- Data lineage: origin, owner, consumers, copied or referenced, behavior on change, delete and sync failure.
- Design decisions in four buckets: verified, interpreted, unverifiable, problems.

### Dependency (Dependency and Purchasing Analyst)
Output: `03-dependencies.md`
- Classify each dependency: 1 platform infrastructure, 2 mandatory commercial, 3 optional integration, 4 convenience, 5 data-sharing.
- Module dependency matrix.
- Test purchase scenarios: module alone, with each dependency, subscription lapses, missing module bought later.
- Broken navigation, empty screens, errors when a dependency is absent.
- Where entitlements are enforced (UI only or API too).
- Recommend shared services, contracts, adapters, or graceful degradation where needed.

### UX (UI/UX Researcher)
Output: `04-ux.md`
- For each significant page: user task, intended user, why each component exists, why it sits where it does, feedback, what happens next.
- Judge with only the principles that apply (Nielsen, Hick, Fitts, Gestalt, progressive disclosure, accessibility).
- Find unnecessary elements, repeated interactions, confusing terms, inconsistency.
- Visual claims require screenshots or a running UI. Otherwise label "code-inferred, visually unverified" and ask me for screenshots.

### Market (Business and Market Strategist)
Output: `05-market.md`
- ICP: industry, size, digital maturity, decision-maker vs end user, budget, motivation.
- Separate: could use it, truly needs it, willing to pay, reachable by Axinix.
- Current sourced competitors: pricing, strengths, weaknesses, complaints.
- Classify each claimed advantage: genuine, incremental, standard, unsupported claim, or technically interesting but commercially irrelevant.
- Museum Test for every major capability.

### Reviewer (Synthesis and Quality Control)
Output: `06-module-report.md`
- Merge the existing role files into the 18-section module report.
- Run the quality checklist.
- List findings with priority (P0–P3), complexity and impact.
- List open questions and evidence still needed.
- Do not redo analysis already done. Flag gaps instead.

---

## 3. Ready-to-Paste Examples

### One role
```
Use the workhub-product-intelligence skill.

Module: Payroll
Roles for this run: Dependency
Output folder: workhub-analysis/modules/payroll/

[paste the rules 1–9 from the prompt above]
```

### Two roles
```
Use the workhub-product-intelligence skill.

Module: Attendance
Roles for this run: Business, Architect
Output folder: workhub-analysis/modules/attendance/

[paste the rules 1–9 from the prompt above]
```

### All roles
```
Use the workhub-product-intelligence skill.

Module: Leave Management
Roles for this run: ALL
Output folder: workhub-analysis/modules/leave-management/

[paste the rules 1–9 from the prompt above]
```

---

## 4. Choosing How Many Roles

| Token budget | Suggested run |
|---|---|
| Small | One role: Dependency, or Business |
| Medium | Two roles: Business + Architect, or Dependency + UX |
| Large | Business → Architect → Dependency → UX |
| Very large | ALL, ending with Reviewer |

Market and Reviewer work best after the others exist, so run them last.

## 5. Platform-Level Run (after all modules are done)

```
Use the workhub-product-intelligence skill.

Scope: Whole platform
Phase: 7 (platform-wide evaluation), then 8 (strategy)

Read the ledger and all module reports. Do not re-analyze modules.
Produce: platform architecture map, module interaction diagram, commercial dependency diagram,
cross-module workflow diagrams, data ownership map, positioning assessment, overall ICP,
competitive matrix, gaps and opportunities, and a prioritized roadmap.
Flag contradictions between module reports. Use the same evidence tags and rules.
```
