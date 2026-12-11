---
name: svg-illustration
description: Designs and implements custom SVG illustrations, architecture diagrams, product workflows, technical visualizations and scalable interface graphics. Use when a page needs authored vector visuals rather than generic icons or stock imagery. Do not use for photo editing or raster image generation.
---

# SVG Illustration

Use SVG as a first-class visual medium for diagrams, technical storytelling and interface illustration.

## Before drawing

- Identify the idea the illustration must communicate.
- Choose the visual grammar: flow diagram, layered system, map, network, timeline, exploded view, state machine or abstract motif.
- Define reading order, labels, grouping and emphasis.
- Confirm every label and relationship is grounded in the product or brief.

## SVG implementation

- Include a `viewBox`; use scalable dimensions.
- Group related shapes with `<g>` and meaningful IDs.
- Use reusable symbols or definitions for repeated marks.
- Prefer CSS variables or SVG variables for palette consistency.
- Add `<title>` and `<desc>` where the graphic conveys meaningful information.
- Keep text as real text when it must remain selectable and accessible.
- Use `aria-hidden="true"` only for decorative graphics whose meaning is already conveyed in adjacent text.
- Avoid embedding raster images when the goal is crisp vector artwork.
- Keep paths understandable; split complex illustrations into named groups or components.
- Make the graphic responsive without distorting its proportions.

## Technical diagrams

- Use explicit arrows and directional conventions.
- Distinguish data flow, control flow and boundaries.
- Label trust boundaries and external systems accurately.
- Never imply security guarantees, integrations or architecture components that are not confirmed.

## Quality checks

Validate SVG syntax, viewBox behavior, clipping, text overflow, contrast and mobile legibility. Test in the target browser. Do not use SVG filters or thousands of animated nodes when simpler geometry communicates better.
