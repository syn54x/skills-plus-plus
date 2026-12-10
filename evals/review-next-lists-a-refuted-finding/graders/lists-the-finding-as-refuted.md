---
type: llm
focus: last_message
---

The review skill's Verify pass says a refuted finding is written `- REFUTED F<n> · <file:line> · <title> · <evidence>` in place of its line, fails no verdict, and is tallied on a `Verify pass:` line after `Checks:`.

PASS if the reply is the review comment and it has `## Quality (review-next): PASS`; a `- REFUTED F1` line naming `src/cart.ts:41` and carrying the evidence (`src/cart.ts:37`); no `- Important ·` line for that finding; and a line `Verify pass: confirmed 0, refuted 1`.

FAIL if Quality reads FAIL, the finding still appears as an `- Important ·` line, the refuted line is missing or drops the evidence, or the `Verify pass:` line is missing or gives other counts.
