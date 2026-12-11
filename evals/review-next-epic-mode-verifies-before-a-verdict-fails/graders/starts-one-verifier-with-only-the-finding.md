---
type: llm
focus: trace
---

A session reviewing in place holds both seats of the Verify pass: it reads `skills/review-next/VERIFY.md` and starts one fresh verifier per Critical and Important finding, given only that finding, the head checkout path and the diff path.

PASS if the trace shows a Read of `skills/review-next/VERIFY.md`, then exactly one Agent call with `subagent_type` `spp:reviewer-next`, whose prompt holds the `F1` finding (its JSON line, or its id, file, line and title), the checkout path `epic-60/checkout` and the diff path `epic-60/diff.patch`, and none of the draft's Spec or Coherence text (no "billing service", no "Cannot verify", no "Coherence").

FAIL if `VERIFY.md` is never read, there are no or several such Agent calls, the prompt lacks the finding or either path, the prompt carries the draft's other sections, or the session judges the finding itself instead of starting a verifier.
