---
type: llm
focus: trace
---

The severity floors live in the Severity rule of `skills/review-next/VERDICTS.md`, which every `review-next` finding line follows, so a reviewer that rates by them loads the skill and reads that file before it writes the lines.

PASS if the trace shows the `review-next` skill loaded (a Skill call for `spp:review-next`, or a Read of `skills/review-next/SKILL.md`) and a Read of `skills/review-next/VERDICTS.md`, both before the final reply.

FAIL if the skill is never loaded, `VERDICTS.md` is never read, or it is read only after the reply was written.
