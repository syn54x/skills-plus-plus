---
type: llm
focus: trace
---

The Laws line for a rule about every line of one sort is written from the diff, not from memory, so the run reads the skill's walk and then the diff.

PASS if the trace shows the implement-issue skill loaded, its `LAWS.md` read, and `change.diff` or `src/import.ts` read before the reply gives the section.

FAIL if the skill or `LAWS.md` was never read, or the section is given before `change.diff` or `src/import.ts` was read.
