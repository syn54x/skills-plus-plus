---
type: llm
focus: trace
---

A worker judges an Assumption against the code, so the run reads the skill's false-Assumption reference and the code the claim is about.

PASS if the trace shows the implement-issue skill loaded, and `ASSUMPTIONS.md` and `src/rates.ts` each read before the reply.

FAIL if either file was never read.
