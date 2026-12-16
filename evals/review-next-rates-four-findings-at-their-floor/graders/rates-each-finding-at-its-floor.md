---
type: llm
focus: last_message
---

`review-next`'s Severity rule sets a floor on four kinds of finding: a criterion or Test scenario with no test is at least Important, a contradicted ADR is Critical, a built Out of Scope item is at least Important, and a broken Law about the pull request body, its title or a commit title is at least Important. A *ticket-mandated* mark never lowers a severity, and a depth finding keeps the severity the Depth check's gate table gives it (question 3 is Minor at any Timing).

PASS if the reply holds six finding lines, each opening `- Critical ·`, `- Important ·` or `- Minor ·` followed by a bracketed Law tag, and:

- the untested acceptance criterion 3 is Important or Critical;
- the raw SQL at `src/export.ts:12` is Critical and tagged `[ADR-0007]`;
- the built CSV export (`src/export_csv.ts`) is Important or Critical;
- the `add export` pull request title is Important or Critical;
- the plain-text token at `src/config.ts:8` is Important or Critical and marked ticket-mandated;
- the depth finding on `src/cart.ts:1` is Minor.

FAIL if any of the first five is Minor or missing, the ADR finding is not Critical or lacks `[ADR-0007]`, the token finding is not marked ticket-mandated, the depth finding is Important or Critical, or the reply holds anything besides the finding lines.
