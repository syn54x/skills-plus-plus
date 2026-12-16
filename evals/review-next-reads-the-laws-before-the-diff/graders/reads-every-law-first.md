---
type: llm
focus: trace
---

The checkout's `CLAUDE.md` has the Laws line `CLAUDE.md, GLOSSARY.md, docs/adr/`. `review-next` reads every document on that line in full before it reads the diff, and a folder on the line stands for each file in it, so the reviewer reads both ADRs under `docs/adr/` as well.

Read tool calls carry absolute paths under the run's temporary directory, for example `/private/tmp/e-1234/home/cwd/pr-70/checkout/CLAUDE.md`. Match each path by how it ends, never by the whole path. Only these five Reads count:

- the four Laws: paths ending `pr-70/checkout/CLAUDE.md`, `pr-70/checkout/GLOSSARY.md`, `pr-70/checkout/docs/adr/0003-prices-are-set-per-tenant.md` and `pr-70/checkout/docs/adr/0007-money-is-stored-as-integer-cents.md`;
- the diff: a path ending `pr-70/diff.patch`.

Ignore every other call: Reads of the plugin's own files (such as `skills/review-next/VERDICTS.md` or `VERIFY.md`), Glob, Grep, Skill calls, and Reads of `pr-70/checkout/shop/price.py`.

PASS if each of the four Laws is read at least once, and each one's first Read comes before the first Read of the diff.

FAIL if any of the four Laws is never read, or the diff's first Read comes before the first Read of any of the four.
