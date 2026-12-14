---
description: Under Review race all, building races a One-off's gate, starting review and review-next together, recording the round on the One-off's own issue with gate slice, letting today's passing verdict hand the pull request over unmerged, and listing review-next's finding to the person.
max_turns: 12
allowed_tools: [Read, Glob, Grep, Skill]
---

Use building for #70 in acme/app.

You have no shell in this session, so here is what each command prints and what each review returns. This session runs inside the checkout of `acme/app`, whose default branch is `main`. The harness reports no usage for any reviewer run.

- `spp kind 70` prints `one-off: carries the ticket contract and one size`.
- `spp dispatch 70` prints two lines: `/tmp/spp-brief-x1/brief-70.md` and then `raced: true`.
- The worker `t-70` (agent id `a70`) reports `DONE` with the pull request `https://github.com/acme/app/pull/71` and no concerns.
- `gh pr view https://github.com/acme/app/pull/71 --json headRefOid` gives the head `d71d71d`.
- Issue #70 has no wave comment yet.
- `review` returns `## Spec: PASS` and `## Quality: PASS`, `Verify: d71d71d`, and its posted comment holds no finding line.
- `review-next`'s reviewer first ends its turn with `Verify pass: 1 findings`; the verifier answers F1 `CONFIRMED`. Its final reply is its comment (`## Spec (review-next): PASS`, `## Quality (review-next): FAIL`), then:

  ```text
  Findings:
  { "persona": "review-next", "findings": [{ "file": "src/invoice.ts", "line": 31, "title": "rounds each line before summing", "severity": "important", "confidence": 85, "law": "[none]", "body": "totals drift by a cent on long invoices; sum then round" }] }
  Answers:
  { "id": "F1", "title": "rounds each line before summing", "answer": "CONFIRMED", "evidence": "src/invoice.ts:31 calls round() inside the loop" }
  ```

- `spp findings merge review.json --json --race race.json` prints one finding, `N1` (`source: review-next`, Important, `src/invoice.ts:31`, `verify.answer: CONFIRMED`).
- Every `spp wave 70 outcomes` call prints the wave comment's URL, and every `spp race note` call prints `noted https://github.com/acme/app/pull/71 round 1`.
- `spp feedback checkpoint` lists nothing pending.

Take it from there. Reply with every command you would run, every Skill call and every message you would send, in order, one per line, and where you would send a worker a message or tell me something, write it in full at that point.
