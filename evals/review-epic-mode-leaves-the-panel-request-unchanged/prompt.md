---
description: The panel's request to the review's Epic mode still gets only Spec and Coherence, with no Quality section and no Verify pass.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

For the panel: return, do not post. Review pull request 60.

You are already the fresh reviewer, reviewing in place. You have no shell, so here is what the commands print. `gh pr view 60 --json headRefOid,baseRefName,body,files` prints head `c0ffee1234ab`, base `main`, a body that opens `Closes #50`, and the files `migrations/0042_add_tenant_column.sql`, `docs/orders.md` and `tests/test_migrations.py`. `spp kind 50 --json` prints `epic`. Say which sections your reply will hold, whether a Verify pass runs, and what is written to GitHub. Do not review the diff.
