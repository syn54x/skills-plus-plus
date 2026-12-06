# Assumptions

How harden writes a contract's `## Assumptions` section and settles each **Assumption** in it. Read this before writing What to build, and finish every heading below before the body goes to the issue.

## Where to look

An **Assumption** is a claim that must be true for the contract's design to work. Read What to build, Files owned, Interfaces and the plan you were handed, and list each claim they rest on: a function behaves a certain way, a caller exists or does not, a value arrives in a known form.

Look first at the risky shapes: ordering or concurrency, cancellation, rollback, state shared across sessions or checkouts, an upgrade path. They are where a wrong guess costs most, and they are a place to look, never a filter. A claim of any shape that the design rests on is listed.

An Assumption `to-tickets` hands down with the slice is always listed, in the Epic's words, and settled like any other, never dropped.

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

## Settling one by proof

An Assumption goes to proof when reading the code on the base branch cannot settle it and no person's decision would: how two concurrent calls interleave, whether a rollback undoes a write. The risky shapes under *Where to look* are where these turn up.

Call the Skill tool with "prototype" and take its Proof shape, even when the two runs are already in hand: its rules decide whether a run counts as red, and only runs that meet them are evidence. You change no code in the working checkout, so build the prototype in a scratch copy of the base branch, as the deliberate break for a **Keeper** is. The prototype's pushed `prototype/<slug>` branch, its command and its two commits become the evidence. After the kind word, the `Evidence:` line names the branch, the command and both commits:

```markdown
- Two same-second notes are ordered by arrival, so the later-posted one is the latest.
  Evidence: proven, `prototype/same-second-notes`: `node --test spp/test/notes.test.ts` red at `1a2b3c4`, green at `5d6e7f8`
  If false: the board shows a stale note, and the fix needs a sequence number on each note.
```

The proving test becomes one Test scenario line, in the usual `<action> → <result>` form, ending ``; proven by `prototype/<slug>` ``:

```markdown
- Integration: two workers post a note in the same second → the board shows the later-posted one as latest; proven by `prototype/same-second-notes`
```

The path where the worker will write that test joins Files owned as a `Test:` entry, and the Verify block runs it. The line skips the **Necessity check**: it was seen red on the base branch. The change that turned the command green is the mechanism What to build may now name, by the rule under *Mechanism or outcome*.

**A seam Assumption** is one the caller hands down with the far-side Sub-issue named: two Sub-issues meet at it, one producing an interface and the other consuming it. It is settled by one Proof prototype whose test drives the seam end to end with the far side stubbed. On the producing side, the contract carries the `proven` Evidence line and the Test scenario line ending ``; proven by `prototype/<slug>` ``, and Files owned holds that test's path. On the consuming side, the caller hands over the producing side's Evidence line: copy it unchanged, run no second proof, and add no Test scenario line, because the producing side owns the test.

A proof whose command stays red with the change in place shows the claim is false. Change the design so it no longer rests on the claim and list the Assumptions again; when no design you can choose holds, leave the Assumption `unchecked`.

With no shell to run a proof, the Assumption stays `unchecked` and the issue goes to `needs-info` by the route under *When one stays open*. Its bullet in the **Still open** comment names the Assumption and the command a proof would run.

The step is done when every Assumption sent to proof is `proven` with its branch, command and both commits, or `unchecked` for one of the two reasons above.

## Mechanism or outcome

A mechanism is the means by which a fix works (a lock taken, a statement issued, a call reordered), as opposed to what its user observes afterwards. What to build and the Acceptance criteria name a mechanism only when a `proven` Assumption backs it. Otherwise they state the outcome: "`report --since 2026-01-01` lists only entries on or after that date", never "filter the entries in the SQL query that loads them". The plan's proposed means may be mentioned as a suggestion the worker is free to drop.

Once the outcome replaces the mechanism, the claim that the mechanism works leaves the list, because the contract no longer rests on it. Files owned and Interfaces still name files and shapes.

## When one stays open

An `unchecked` Assumption stays `unchecked` in the body; rewording it to get past the lint hides the guess the lint exists to catch. Write the body with it marked `unchecked`, then route the issue to `needs-info` as `SKILL.md` does for any gap that needs a person. In the **Still open** comment, put one bullet per open Assumption: the claim, and the question a person must answer or the check that would settle it.

On a repeat call that brings the answer, the line becomes `decided` with the person's words quoted, or `read` when a **Proxy** answered from a source, and `spp lint ticket` runs again.
