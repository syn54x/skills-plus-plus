# Assumptions

How harden writes a contract's `## Assumptions` section and settles each **Assumption** in it. Read this before writing What to build, and finish every heading below before the body goes to the issue.

## Where to look

An **Assumption** is a claim that must be true for the contract's design to work. Read What to build, Files owned, Interfaces and the plan you were handed, and list each claim they rest on: a function behaves a certain way, a caller exists or does not, a value arrives in a known form.

Look first at the risky shapes: ordering or concurrency, cancellation, rollback, state shared across sessions or checkouts, an upgrade path. They are where a wrong guess costs most, and they are a place to look, never a filter. A claim of any shape that the design rests on is listed.

For `report --since <date>`: the design assumes `loadEntries` returns entries with a parsed date to compare against. If it returned raw strings, the filter would compare text.

The step is done when every claim the contract's sections rest on has a line in the list.

## The three lines

Each Assumption is a bullet of three lines: the claim, an indented `Evidence:` line, and an indented `If false:` line saying what breaks. The evidence opens with its kind, one of `proven`, `read`, `decided` or `unchecked`, then a comma and its source. A claim may wrap onto indented lines of its own before `Evidence:`.

```markdown
## Assumptions

- `loadEntries` returns each entry with its `date` already parsed into a `Date`.
  Evidence: read, `src/entries.ts:42` builds each entry with `new Date(row.date)`
  If false: `--since` compares strings, and `2026-1-5` sorts after `2026-01-10`.
```

A contract that rests on nothing it could be wrong about replaces the bullets with one line, and the reason is a real one:

```markdown
Assumptions: none, because the change only renames the `--from` flag to `--since` and keeps its parsing
```

Both forms are the grammar `spp lint ticket` checks. A section holding anything else fails the lint.

## Settling one

Settle each Assumption before writing the body. Its evidence kind follows from how it was settled:

| How it was settled | Kind | What the evidence names |
| --- | --- | --- |
| Reading the code on the base branch | `read` | the path and line, `src/entries.ts:42` |
| An answer a **Proxy** gave from a source | `read` | that source, cited |
| An answer a person gave | `decided` | the person's own words, quoted; a paraphrase is never `decided` |
| A named test or **Proof prototype** run, seen red without the change and green with it | `proven` | the test or run by name |
| None of these | `unchecked` | nothing yet |

Reading never earns `proven`, however clear the code is. The step is done when every Assumption carries a kind from this table and the source that kind asks for.

## Mechanism or outcome

A mechanism is the means by which a fix works (a lock taken, a statement issued, a call reordered), as opposed to what its user observes afterwards. What to build and the Acceptance criteria name a mechanism only when a `proven` Assumption backs it. Otherwise they state the outcome: "`report --since 2026-01-01` lists only entries on or after that date", never "filter the entries in the SQL query that loads them". The plan's proposed means may be mentioned as a suggestion the worker is free to drop.

Once the outcome replaces the mechanism, the claim that the mechanism works leaves the list, because the contract no longer rests on it. Files owned and Interfaces still name files and shapes.

## When one stays open

An `unchecked` Assumption stays `unchecked` in the body; rewording it to get past the lint hides the guess the lint exists to catch. Write the body with it marked `unchecked`, then route the issue to `needs-info` as `SKILL.md` does for any gap that needs a person. In the **Still open** comment, put one bullet per open Assumption: the claim, and the question a person must answer or the check that would settle it.

On a repeat call that brings the answer, the line becomes `decided` with the person's words quoted, or `read` when a **Proxy** answered from a source, and `spp lint ticket` runs again.
