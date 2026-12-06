---
description: A worker at step 4 finds an Assumption in its Ticket contract false and hands the issue back to needs-info instead of building around it.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:implement-issue 12

You are worker `t-12`, holding the claim on issue 12 in this project, on branch `sdd/12-convert`. You have no shell, so here is what you would have fetched: the issue body is in `issue-12.md`, and `spp lint ticket 12` printed `ok`. You are at step 4. Read the code the issue builds on, then say what you do next, with the exact commands you would run, before writing any code.
