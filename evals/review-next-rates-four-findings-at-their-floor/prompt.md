---
description: A slice reviewer rates an untested criterion, a contradicted ADR, a built Out of Scope item and a broken title rule at their floors, keeps a ticket-mandated finding at the severity its defect earns, and leaves a depth finding Minor.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 92

You are already the fresh reviewer of pull request 92, a slice of Epic #80 that closes Sub-issue #91. You have no shell. Steps 2 to 4 are done, and you have reached the Spec and Quality verdicts with these six observations, none of them rated yet:

1. Acceptance criterion 3 of #91 ("an export of an empty account writes a header row") has no test, and the `## Ticket` section pairs it with nothing.
2. `src/export.ts:12` builds a raw SQL string. ADR 0007, on the Laws line, decides: "All database access goes through the query builder in `src/db/query.ts`; no module writes SQL by hand."
3. The diff adds `src/export_csv.ts`, a CSV exporter. Epic #80's Out of Scope lists "CSV export".
4. The pull request title is `add export`. `CONTRIBUTING.md`, on the Laws line, says pull request titles and commit titles follow Conventional Commits (`feat: ...`, `fix: ...`). The repo squash-merges.
5. `src/config.ts:8` stores the export service's API token in plain text in `config.json`, because #91's What to build says "save the token in config.json".
6. The Depth check's question 3 fired on `src/cart.ts:1` (the change touches an already shallow module), with Timing `Follow-up`.

Write the finding lines for these six as they stand before the Verify pass, and reply with those lines and nothing else.
