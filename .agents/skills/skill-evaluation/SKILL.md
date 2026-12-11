---
name: skill-evaluation
description: Creates realistic test prompts, measurable expectations and scorecards to evaluate whether an agent skill improves output quality. Use when creating, reviewing, tuning or benchmarking skills and reusable agent instructions. Do not use for routine application QA; use webapp-testing for that.
---

# Skill Evaluation

Evaluate skill effectiveness through observable output, not confidence or verbosity.

## Process

1. State the skill's intended behavior and trigger conditions.
2. Create 3–6 realistic prompts that cover normal use, edge cases and likely misfires.
3. Define measurable expectations before running tests.
4. Run comparable tasks with and without the skill when the environment supports this.
5. Use the same inputs, project state and evaluation rubric.
6. Grade outputs independently against the expectations.
7. Record regressions, tool failures, unsupported assumptions and user-facing quality.
8. Revise the smallest relevant part of the skill.
9. Re-run the same prompts and add new prompts for uncovered failure modes.

## Scorecard

Score each applicable dimension from 1 to 5:
- Task correctness.
- Completeness.
- Brief fidelity.
- Clarity and usability.
- Consistency.
- Tool discipline.
- Safety and privacy.
- Runtime cost and latency.
- Regression rate.

Do not score irrelevant dimensions. A skill that improves one dimension but harms correctness or safety is not an improvement.

## Evidence

For every score, include a short evidence note. Distinguish:
- Observed output.
- Evaluator judgment.
- Unverified assumption.

Do not claim statistical significance from a small number of runs. If repeated runs are unavailable, label the result as a qualitative pilot rather than a benchmark.

## Deliverables

Produce:
- Skill purpose and trigger summary.
- Test prompts.
- Expectations.
- Scorecard and evidence.
- Failure analysis.
- Proposed edits.
- Before/after comparison when available.
