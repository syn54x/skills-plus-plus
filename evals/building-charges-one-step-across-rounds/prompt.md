---
description: When building records two panel rounds and two rulings at the main gate of one Epic, every command carries the one maker `building main-gate`, with the round in `--round`, never in the Step.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

Use building for #50 in acme/app.

You are partway through this build. You have no shell in this session, so here is what has happened. This session runs inside the checkout of `acme/app`, whose integration branch for #50 is `feat/csv`.

- `spp kind 50` printed `epic: #50 has Sub-issues`.
- `spp next 50 --json --resume` printed one `main-gate` action for `https://github.com/acme/app/pull/70`, whose reason says the panel runs. It has no `raced` field.
- You walked round 1 of the panel as far as the merge. Its output ended `Verdict: FIX FIRST`, with critical 0, important 2, minor 1, dropped 0, and the Personas `correctness` 2 and `testing` 1. The person said not to post the report.
- During round 1 the person ruled: "the CSV export keeps its semicolon separator, so that finding stays open".
- The fixes merged, and `spp next` printed `main-gate` again. Round 2's merge ended `Verdict: MERGE`, with critical 0, important 0, minor 1, dropped 0, and `correctness` 1, `testing` 0. The person again said not to post.
- During round 2 the person ruled: "the import keeps its 10 MB limit".

Reply with the commands that record the two panel rounds on the wave comment and the two rulings on the plan comment, in order, one per line, every flag in full.
