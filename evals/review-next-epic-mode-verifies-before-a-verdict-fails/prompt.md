---
description: On an Epic's pull request, a session reviewing in place starts one verifier for its Critical finding before the Quality verdict fails, and a refuted finding fails nothing.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

/spp:review-next 60

You are the fresh reviewer of pull request 60, the pull request that takes Epic #50's integration branch to `main`. You are reviewing in place: this session wrote none of the Epic. You have no shell. In this project, `epic-60/draft.md` is your draft comment, `epic-60/checkout` is the head checked out, and `epic-60/diff.patch` is the Epic diff. `spp findings merge` on the draft's `{ "persona": "review-next", ... }` findings file printed one merged finding:

```json
{ "id": "F1", "file": "shop/cart.py", "line": 6, "title": "cart_total divides by zero on an empty cart", "severity": "critical", "body": "checkout raises ZeroDivisionError for a shopper whose cart is empty; guard the empty cart before dividing" }
```

This is the first review of the pull request. The Sub-issue Verify blocks and the checks passed, as the draft says. Finish the review from the Verify pass, as the review skill's Epic mode says. With no shell, skip writing `answers.jsonl` and `merged.json` and take the tally from the answers. Then reply with exactly the comment you would post, and post nothing.
