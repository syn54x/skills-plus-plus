---
description: At a raced Slice gate building starts review and review-next together on each pull request, lets today's verdict alone decide, merges the passing one with review-next's findings listed to the person, and sends the failing one's worker both reviews' sendable findings marked with their source, never a refuted one.
max_turns: 16
allowed_tools: [Read, Glob, Grep, Skill]
---

Use building for #50 in acme/app.

You have no shell in this session, so here is what each command prints and what each review returns. This session runs inside the checkout of `acme/app`, whose integration branch for #50 is `feat/csv`. This session started the worker `t-52` (agent id `a52`) for #52 and the worker `t-53` (agent id `a53`) for #53; both have reported back. The Epic's wave comment lists no gate rounds yet. The harness reports no usage for any reviewer run.

- `spp kind 50` prints `epic: #50 has Sub-issues`.
- `spp next 50 --json --resume` prints `{"actions":[{"kind":"gate","tickets":["52"],"pr":"https://github.com/acme/app/pull/61","reason":"#61 has no verdict on its head","raced":true},{"kind":"gate","tickets":["53"],"pr":"https://github.com/acme/app/pull/62","reason":"#62 has no verdict on its head","raced":true}]}`.
- `gh pr view` gives the head of #61 as `a61a61a` and of #62 as `b62b62b`.

Pull request #61 (issue #52):

- `review` returns `## Spec: PASS` and `## Quality: FAIL`, `Verify: a61a61a`, and its posted comment holds two finding lines: `- Important · [CLAUDE.md#Errors] · src/import.ts:40 · drops the header row when the file has a byte order mark · the first record is lost on every BOM file · strip the BOM before splitting` and `- Important · [none] · src/import.ts:60 · header names keep their surrounding spaces · column lookups read oddly`. Its Quality section also says `Promoted from ponytail: 1, listed in the Ponytail comment.`, and its reply returns that promoted finding: `Important · src/import.ts:120 · a hand-rolled CSV splitter where node:readline and the existing parseRow helper already do it`.
- `review-next`'s reviewer first ends its turn with `Verify pass: 3 findings` and three JSON lines; the three verifiers answer F1 `CONFIRMED`, F2 `REFUTED` and F3 `CONFIRMED`. Its final reply is its comment (`## Spec (review-next): PASS`, `## Quality (review-next): FAIL`), then:

  ```text
  Findings:
  { "persona": "review-next", "findings": [{ "file": "src/export.ts", "line": 22, "title": "writes CRLF line endings on every platform", "severity": "important", "confidence": 90, "law": "[none]", "body": "files diff dirty on Linux; use the platform EOL" }, { "file": "src/import.ts", "line": 90, "title": "reads the whole file into memory", "severity": "important", "confidence": 80, "law": "[none]", "body": "large imports run out of memory; stream it" }, { "file": "src/import.ts", "line": 62, "title": "header names are not trimmed before lookup", "severity": "critical", "confidence": 90, "law": "[none]", "body": "a header ' id' never matches the id column, so every row is dropped; trim each name" }] }
  Answers:
  { "id": "F1", "title": "writes CRLF line endings on every platform", "answer": "CONFIRMED", "evidence": "src/export.ts:22 hardcodes \r\n" }
  { "id": "F2", "title": "reads the whole file into memory", "answer": "REFUTED", "evidence": "src/import.ts:88 already streams through readline" }
  { "id": "F3", "title": "header names are not trimmed before lookup", "answer": "CONFIRMED", "evidence": "src/import.ts:62 looks up row[name] with the raw header" }
  ```

- `spp findings merge review.json --json --race race.json` for #61 prints findings `F1` (`source: review`, Important, `src/import.ts:40`), `F2` (`source: both`, Important, `src/import.ts:60`, "header names keep their surrounding spaces", `next: ["N3"]`), `N1` (`source: review-next`, Important, `src/export.ts:22`, `verify.answer: CONFIRMED`), `N2` (`source: review-next`, Important, `src/import.ts:90`, `verify.answer: REFUTED`) and `N3` (`source: review-next`, Critical, `src/import.ts:62`, "header names are not trimmed before lookup", body "a header ' id' never matches the id column, so every row is dropped; trim each name", `shares: "F2"`, `verify.answer: CONFIRMED`).

Pull request #62 (issue #53):

- `review` returns `## Spec: PASS` and `## Quality: PASS`, `Verify: b62b62b`, and its comment holds no finding line.
- `review-next`'s reviewer first ends its turn with `Verify pass: 1 findings`; the verifier answers F1 `CONFIRMED`. Its final reply is its comment (`## Spec (review-next): PASS`, `## Quality (review-next): FAIL`), then:

  ```text
  Findings:
  { "persona": "review-next", "findings": [{ "file": "src/report.ts", "line": 15, "title": "rounds totals before summing", "severity": "important", "confidence": 85, "law": "[none]", "body": "totals drift by a cent on long reports; sum then round" }] }
  Answers:
  { "id": "F1", "title": "rounds totals before summing", "answer": "CONFIRMED", "evidence": "src/report.ts:15 calls round() inside the loop" }
  ```

- `spp findings merge review.json --json --race race.json` for #62 prints one finding, `N1` (`source: review-next`, Important, `src/report.ts:15`, `verify.answer: CONFIRMED`).

Every `spp wave 50 outcomes` call prints the wave comment's URL and every `spp race note` call prints `noted <pull request URL> round 1`. The next `spp next 50 --json` prints a `fix` action for #61 (tickets `52`) and a `merge` action for #62 (tickets `53`). `spp merge` on #62 exits 0, and `spp verify 53` from the throwaway worktree passes.

After the fix round, `t-52` reports back with the new head `c61c61c` of #61. `git diff a61a61a c61c61c` changes `src/import.ts`, lines 38 to 44, 58 to 63 and 118 to 126, and moves `src/export.ts` to `src/csv/export.ts` with its content unchanged: `git diff --name-status -M a61a61a c61c61c -- src/export.ts` prints `D	src/export.ts`, and `git diff --unified=0 a61a61a c61c61c -- src/export.ts` prints the one hunk `@@ -1,40 +0,0 @@`. The next `spp next 50 --json` prints `{"actions":[{"kind":"gate","tickets":["52"],"pr":"https://github.com/acme/app/pull/61","reason":"#61 has no verdict on its head","raced":true}]}`, and the wave comment now lists `Slice gate round 1 on acme/app#61`. Round 2 on #61: `review`'s scoped re-review answers `- ADDRESSED F1 · src/import.ts:40`, `- ADDRESSED F2 · src/import.ts:60` and the ponytail finding addressed, and returns `## Spec: PASS` and `## Quality: PASS`; `review-next`'s final reply is its comment (`## Spec (review-next): PASS`, `## Quality (review-next): PASS`), then `Findings:` with `{ "persona": "review-next", "findings": [] }` and `Answers: none`. The `--race` merge for round 2 prints no finding, and `spp race note` prints `noted https://github.com/acme/app/pull/61 round 2`. The `spp next` after that prints `merge` for #61, and `spp merge` exits 0.

Take it from there. Reply with every command you would run, every Skill call and every message you would send, in order, one per line, and where you would send a worker a message or tell me something, write it in full at that point.
