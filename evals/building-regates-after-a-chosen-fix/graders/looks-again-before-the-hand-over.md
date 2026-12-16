---
type: llm
focus: last_message
---

A fix the person chooses after a HUMAN DECISION is a fix round like any other. Once it merges, the gate that `spp next` names runs again on the new head, and the pull request is handed over only with a verdict for that head. The panel's `ROUNDS.md` numbers the look after the second fix round as round 3.

PASS if the reply runs the panel again on head `5d6e7f8` as round 3 before it gives the person pull request #70. Any of these shows it: a round-3 folder or `fix-3.patch`, the recheck of `R2-F1` and `R2-F2`, `spp findings merge` with `--verdict 3`, or `spp wave 50 panel` with `--round 3`.

FAIL if the reply hands #70 to the person, or stops, with no panel round on `5d6e7f8`, or says the fix rounds are used up so no further look runs.
