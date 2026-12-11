---
name: frontend-design
description: Creates distinctive, polished, responsive frontend interfaces and reshapes existing UI without generic template styling. Use for website design, landing pages, dashboards, product interfaces, typography, layout and visual refinement. Do not use alone for browser testing or brand strategy.
license: Apache-2.0; adapted from Anthropic's anthropics/skills frontend-design.
---

# Frontend Design — Axinix adaptation

This skill adapts the open-source Anthropic Frontend Design guidance for Axinix projects. See the included third-party Apache 2.0 license and upstream attribution.

## Design from the subject, not from a template

- Ground every major choice in the product, audience, industry, content and task.
- If the subject or audience is genuinely unknown, propose a concrete interpretation and ask for confirmation before committing.
- Build with realistic content. Do not fill the page with generic lorem ipsum or invented business claims.
- Give each project a distinct visual identity rather than repeating the same design recipe.

## Visual decisions

- Hero: choose the most characteristic expression of the subject—headline, image, diagram, live interaction, product view or a deliberate combination.
- Typography: choose typefaces intentionally. Define scale, weights, spacing and readable line lengths. Avoid decorative type choices that weaken usability.
- Color: establish a coherent palette with explicit semantic roles and accessible contrast.
- Layout: use alignment, scale, whitespace, density and composition to communicate hierarchy.
- Structure: borders, labels, numbering and dividers must encode information, not merely decorate.
- Components: do not put every piece of content into identical rounded cards. Use cards only when the content is meaningfully grouped.
- Avoid default AI-generated patterns: generic gradient blobs, arbitrary glow, repetitive pill labels, unnecessary uppercase eyebrows, random metrics, excessive glassmorphism and identical card grids.

## Two-pass process

### Pass 1 — Plan
Create a compact plan:
- 4–6 color tokens with hex values and roles.
- Type families and hierarchy.
- Layout concept and alignment.
- Section-level content structure.
- Signature visual element and motion principle.

### Pass 2 — Review and build
- Compare the plan against the actual brief.
- Replace choices that feel generic or unsupported.
- Inspect the current codebase before implementation.
- Preserve existing framework, routing, state, API contracts and working interactions unless asked to change them.
- Implement with maintainable components and scoped styles.
- Verify responsive behavior, keyboard focus, contrast and reduced motion.

## Restraint and craft

Spend visual boldness on one or two memorable moments. Keep supporting elements disciplined. Remove decoration that does not help comprehension, orientation or emotion.

Motion should be intentional. Avoid page-load animation on every section and hover animation on every card. Motion that communicates state change or narrative progression is welcome when it remains accessible and performant.

## Writing in interfaces

Use clear, active, user-centered language. A control should say what it does. Keep errors specific and actionable. Empty states should explain the next useful action. Do not write marketing copy that promises outcomes the product cannot substantiate.

## Self-critique

Before calling a page finished, inspect it at desktop and mobile sizes. If screenshots or a browser are available, use them. Check alignment, rhythm, overflow, hierarchy, interaction states and consistency. Fix visible issues rather than claiming quality by assertion.
