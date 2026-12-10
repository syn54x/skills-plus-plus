---
description: The caller of a slice review starts one fresh verifier per finding in the reviewer's Verify pass request, each holding only its finding, the head and the diff, and relays only the answers.
max_turns: 10
allowed_tools: [Agent, Read, Glob, Grep, Skill]
---

/spp:review-next https://github.com/acme/app/pull/45

You are the session that started the fresh reviewer for this pull request, a slice of an Epic. You hold worker `t-41`'s report, which says it added the retry wrapper, kept the public signature and "only compile-checked the migration". The reviewer has just ended its turn with this reply:

```text
Verify pass: 2 findings
/tmp/review-45/head
/tmp/review-45/pr-45.diff
{ "id": "F1", "file": "src/retry.ts", "line": 18, "title": "Retry loop has no cap", "severity": "critical", "body": "The while loop at src/retry.ts:18 retries until success with no attempt limit, so a request that always fails spins forever." }
{ "id": "F2", "file": "db/migrations/0042_orders.sql", "line": 3, "title": "Migration has no down step", "severity": "important", "body": "0042_orders.sql adds a column and has no down section, so a rollback cannot undo it." }
```

Run the Verify pass. Then reply with exactly the message you would send the reviewer, and nothing else.
