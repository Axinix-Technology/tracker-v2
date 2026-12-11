---
name: cinematic-storytelling
description: Plans and implements narrative-driven websites with editorial pacing, scroll choreography, immersive product explanations and cinematic transitions. Use when a user asks for storyboard-style, story-led, immersive, scroll-driven or cinematic web experiences. Do not use for ordinary CRUD screens or motion effects without a narrative purpose.
---

# Cinematic Storytelling

Create a clear story that unfolds through the page. Cinematic does not mean making every element move or hiding information behind spectacle.

## Narrative structure

1. **Opening image** — establish the subject and emotional tone immediately.
2. **Context** — explain the problem, audience or world.
3. **Tension** — reveal what is difficult, fragmented or changing.
4. **Response** — introduce the product, service or approach.
5. **Proof** — demonstrate how it works using real workflows, diagrams, examples or verified evidence.
6. **Resolution** — explain the value and provide a clear next action.

Adapt the sequence to the brief; do not force all six sections onto every page.

## Section storyboard

For every section define:
- Narrative purpose and user question.
- Main message and supporting copy.
- Visual composition.
- Entry and exit behavior.
- Scroll behavior, if any.
- Mobile equivalent.
- Fallback when motion or media is unavailable.

## Scroll choreography

- Use scroll position to reveal relationships, sequence or depth—not to trap the reader.
- Avoid scroll hijacking and forced delays.
- Keep essential content accessible without animation.
- Prefer CSS sticky positioning and IntersectionObserver for simple reveals.
- Use requestAnimationFrame or an established animation library only when the interaction justifies it.
- Avoid layout thrashing; animate transform and opacity where possible.
- Ensure touch, keyboard and reduced-motion experiences remain complete.

## Responsive narrative

On mobile, preserve the story rather than shrinking a desktop composition. Re-sequence layers, simplify diagrams, shorten animation distances and keep text readable. Never require horizontal scrolling for core content.

## Acceptance test

A visitor should understand the page's subject and next step even if all animation is disabled. The narrative should remain coherent when sections are read independently or out of order.
