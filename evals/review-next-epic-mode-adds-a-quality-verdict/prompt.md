---
description: On an Epic's pull request, the review plans Spec, Coherence and Quality with the Verify pass, and runs only the focus the diff's files trigger.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 60

You are already the fresh reviewer, reviewing in place. You have no shell, so here is what the commands print. `gh pr view 60 --json headRefOid,baseRefName,body,files` prints head `c0ffee1234ab`, base `main`, a body that opens `Closes #50`, and the files `migrations/0042_add_tenant_column.sql`, `docs/orders.md` and `tests/test_migrations.py`. `spp kind 50 --json` prints `epic`. Say which sections the comment will hold, and which checks run beyond correctness, tests, depth and Laws, and why. Do not review the diff.
