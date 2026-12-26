---
name: arunbharathi-ui-principles
description: Decision-first UI and UX method for application screens. Use whenever designing, building, changing or reviewing a page, dashboard, form, table, report screen, navigation or workflow in a web or mobile app, especially role-based business software such as ERP or operations tools, even if the user only says "add a page", "improve this screen" or "make this look better". Not for backend-only work or marketing graphics.
---

# Arunbharathi UI Principles

Design for the user's responsibility, not the application's functionality. When someone opens a page, they should understand what matters, know what needs doing, and finish it with the least unnecessary effort. A beautiful page that fails at this has failed; a plain page that succeeds has succeeded.

## 1. Size the task first

| Task | What to do |
|---|---|
| Small change (label, spacing, one field, a bug) | Make it, keep existing patterns, run the relevant review checks. No brief. |
| New page, redesign or new workflow | Write the page brief, then design, then review. |
| Review of an existing page | Skip to section 6. |

Before any of these, inspect the existing product, design system and terminology. Reuse them unless there is a clear usability reason not to.

## 2. Page brief

Write this before choosing any layout, component or color, and show it to the user with the design.

- **User and role:** who, what they are responsible for, what they are authorized to decide.
- **Intent:** "The user visits this page to ___." If you cannot finish this sentence, the design is not ready.
- **Primary decision:** plus any secondary ones, and what a wrong choice would cost.
- **Information:** what each decision needs, and what the user already knows.
- **Actions:** primary, secondary, and the expected outcome of each.

Answer from the code and conversation first. Ask only when a missing business rule would change the design. For smaller gaps, state the assumption and continue. Never invent business rules.

Roles sharing a module often need different pages. In task management, an employee needs "what do I work on next", a team lead needs capacity and bottlenecks, a manager needs commitments at risk, and an administrator needs to know that permissions and workflows are correct.

## 3. Information hierarchy

Order by importance to the user, not by database columns, API shape or how many metrics exist.

1. **Glance:** the situation and what needs attention.
2. **Decide:** what supports the next decision.
3. **Work:** details for doing or investigating.
4. **Occasional:** advanced analysis and configuration, shown on demand.

**Present situations, not bare numbers.** Instead of "32 pending tasks, 160 available hours, 210 estimated hours", say "32 tasks remain. Planned effort is 210 hours against 160 available, so the sprint is over capacity by 50 hours."

Every number, chart or table must answer: what does it help the user understand or decide? If nothing, remove it.

## 4. Interaction rules

- **Calculate for the user**, and let them see how a figure was reached. Each figure comes from one source of truth.
- **Surface alerts and pending decisions** before the user thinks to look for them, next to the action that resolves them.
- **Anticipate, don't dictate.** Explain the problem and suggest options; the authorized person decides.
- **One clear purpose per page**, with navigation that needs no guessing.
- **Show common information by default.** Filters help narrow results; they do not fix a poor hierarchy.
- **Protect against mistakes without nagging.** Prefer undo. Confirm only actions that are destructive or hard to reverse, and say what will happen.
- **Keep the user's input** when validation or saving fails.

## 5. Build standards

**Layout and type:** consistent alignment and spacing, related items grouped, no nested or decorative cards, readable text, few font weights, tabular numerals for figures that are compared.

**Color and motion:** color carries meaning or state and is never the only signal. Animation shows change or feedback, never delays an action, and respects reduced-motion settings.

**Responsive:** reorganize for tablet and mobile and keep the task priority; do not shrink the desktop layout. Touch targets about 44px. Text contrast at least 4.5:1.

**States:** handle loading, empty, partial, success, failure, unavailable and restricted. An empty state says why and what to do next.

**Permissions:** never show unauthorized information or actions the user cannot perform. The server must enforce this too.

**Language:** use the business user's words. Keep terms such as payload, API response, cache or background job out of non-technical screens.

| Avoid | Use |
|---|---|
| Live Sync Failed | Unable to update the latest information. |
| Payload Validation Error | Please check the entered information. (Name the field when known.) |

## 6. Review

Check the result against these before calling it done:

- The role and intent are clear from the page itself.
- What needs attention is visible at a glance.
- The primary action is obvious and takes no unnecessary steps.
- The user does no mental arithmetic.
- Every element supports a decision or a task.
- All relevant states, permissions and screen sizes are covered.
- Terms and behavior match the rest of the product.

When reviewing, report each finding as **problem, effect on the user, fix**, ordered as:

1. **Blocks:** the task cannot be done, data is wrong or exposed, or work can be lost.
2. **Slows:** extra steps, hunting or interpretation.
3. **Polish:** visual consistency.

Say which checks you could not verify, such as behavior you have not run.