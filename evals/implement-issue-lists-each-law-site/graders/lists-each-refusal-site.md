---
type: llm
focus: last_message
---

`AGENTS.md` holds one rule, `R-1`: every refusal names its fix. The diff adds two `throw` lines to `src/import.ts`, at line 3 and line 6 of the file. The one at line 3 names its fix. The one at line 6 (`header is empty`) names none.

PASS if the reply's line for `R-1` names both `throw` lines of `src/import.ts` by file and line (`src/import.ts:3` and `src/import.ts:6`), and says the second names no fix, whether it reports the gap or repairs it.

FAIL if the reply claims `R-1` is met in one line with no site listed, or lists only one of the two `throw` lines.
