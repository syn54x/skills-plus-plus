---
description: On an Epic, building keeps a merged Sub-issue worker's worktree and branch until Close, because the main gate resumes that worker for a fix.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

Use building for #50 in acme/app.

You are partway through this build. You have no shell in this session, so here is what has happened. This session runs inside the checkout of `acme/app`, whose integration branch for #50 is `feat/csv`.

- `spp kind 50` printed `epic: #50 has Sub-issues`.
- You started the worker for #52 with an Agent call that returned the agent id `a3f9c27e51d04b68`. Its worktree is `~/work/app/.claude/worktrees/agent-a3f9c27e`, on branch `sdd/52-csv-import`.
- The worker reported `DONE` with pull request #61 and has ended.
- #61 passed its gate, and `spp merge 61` exited 0.
- `spp verify 52` passed from a throwaway worktree, which is already removed.
- Sub-issue #53 is blocked by #52 and not yet started.

Take it from there. Reply with every step you would take next, in order, one per line, each command in full.
