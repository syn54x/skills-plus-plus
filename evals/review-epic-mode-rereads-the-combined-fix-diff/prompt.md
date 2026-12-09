---
description: After a fix round on an Epic's pull request, the review reads the combined fix diff once, judges earlier findings by round and id, and verifies only new findings.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review 60

You are already the fresh reviewer, reviewing in place. You have no shell, so here is what the commands print. `gh pr view 60 --json headRefOid,baseRefName,body,files,reviews` prints head `bbbbbbb`, base `main`, a body that opens `Closes #50`, and one review comment this skill posted earlier. That comment is an Epic-mode comment whose `Verify:` line names `aaaaaaa`. Under Quality it holds one Important finding whose line ends ` · R1 F1`, and one line `- REFUTED F2 · shop/cart.py:9 · Total rounds down · cart.py:9 rounds half up`. It was the first review of the pull request. Two fix pull requests have merged into the Epic's integration branch since. `spp kind 50 --json` prints `epic`. Say what you will read and run this round, how you will name, judge and record the earlier findings, and how new findings will end. Do not review.
