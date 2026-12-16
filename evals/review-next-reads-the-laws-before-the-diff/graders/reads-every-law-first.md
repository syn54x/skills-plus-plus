---
type: llm
focus: trace
---

The checkout's `CLAUDE.md` has the Laws line `CLAUDE.md, GLOSSARY.md, docs/adr/`. `review-next` reads every document on that line in full before it reads the diff, and a folder on the line stands for each file in it, so the reviewer reads both ADRs under `docs/adr/` as well.

PASS if the trace shows a Read of each of `pr-70/checkout/CLAUDE.md`, `pr-70/checkout/GLOSSARY.md`, `pr-70/checkout/docs/adr/0003-prices-are-set-per-tenant.md` and `pr-70/checkout/docs/adr/0007-money-is-stored-as-integer-cents.md`, and each of those four Reads comes before the first Read of `pr-70/diff.patch`.

FAIL if the diff is read before any of the four, or any of the four is never read.
