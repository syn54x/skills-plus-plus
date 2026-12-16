# A raced gate

Read only when a `gate` or `main-gate` action of `spp next` has `raced: true`, when `spp dispatch` printed `raced: true` for a One-off, or when a `fix` follows a gate this file ran. Any other action or gate runs as `EPIC.md` and `ONE-OFF.md` say.

**On a One-off** there is no Epic and no `spp next`. Wherever this file says `<epic>`, pass the One-off's own issue: its wave comment holds only the gate rounds, and `R` is counted from it. `<gate>` is `slice`, and both reviews start as at the Slice gate, `review` getting the pull request as `ONE-OFF.md` step 3 gives it. Step 7 follows today's verdicts by `ONE-OFF.md` steps 3 and 4: a fail is its one fix round, built as Today's verdict fails below says, and a pass hands the pull request to the user, who merges it. Nothing on a One-off merges it.

A raced gate is a **Review race**: today's review and `review-next` both read the pull request, each from a fresh reviewer that knows nothing of the other. Today's verdict alone decides pass or fix, exactly as at an unraced gate. `review-next` can add findings to a fix round; it never causes one, blocks a merge or changes a verdict. `building` is the only recorder of a raced round. It never runs `spp verdict`, and never reads `review-next`'s verdicts as the gate's.

`<gate>` is `slice` for a `gate` action (a slice's pull request or a Fix pull request's) and `main` for a `main-gate` action. `<url>` is the pull request's URL. `R` is one more than the rounds the Epic's wave comment already lists for that gate and pull request (`Slice gate round 1 on owner/repo#31: ...`), so 1 at its first raced gate. Keep each round's files in a scratch folder of its own, outside the checkout.

## One raced round

1. **Start both, blind.** Read the pull request's head commit (`gh pr view <url> --json headRefOid`). Then start both reviews together, before either has returned and before reading any result:
   - At the Slice gate, and at a Main gate with no panel: Call the Skill tool twice, for "review" and "review-next". `review` gets the pull request as `EPIC.md`'s Gate or Main gate gives it.
   - At a Main gate where the panel runs: today's side is the panel walk of `EPIC.md`'s Main gate, and its fan-out starts in the same batch as the one call for `review-next`: Call the Skill tool with "review-next".

   `review-next` gets the request `Return, do not post. Review pull request <PR or URL>.` word for word, with nothing before or after it. Neither reviewer is given the other's findings, verdicts or comment.
2. **Be `review-next`'s caller.** When its reviewer ends a turn with `Verify pass: <n> findings`, start one fresh verifier per JSON line, all together, each given only that line, the head checkout path and the diff file path. Send the reviewer their replies, one per line, as `review-next`'s own steps say, or `Verify pass: not run, <why>` when no verifier could start.
3. **Save what came back.** From `review-next`'s final reply, write the line after `Findings:` to `next-findings.json` and the lines after `Answers:` to `answers.jsonl`, then build the `--race` file:

   ```bash
   spp findings merge next-findings.json --json --verified answers.jsonl > race.json
   ```

   On `Answers: none`, run the same call without `--verified answers.jsonl`. Today's side is the Personas' files in the round's folder where the panel ran. Where today's review is `review`, write `review.json` as `{ "persona": "review", "findings": [...] }` from the review comment's finding lines, each `- <Severity> · [<tag>] · <file:line> · <what is wrong> · ...`, that name a `file:line`: `file` and `line` from it, `severity` in lower case, `title` the "what is wrong" field, `body` the fields after it joined with ` · `, `law` the bracketed tag, `confidence` 100. A comment with no such line gives `"findings": []`.
4. **Merge and record.** Once per round, before any `--set` for it:

   ```bash
   spp findings merge <today's file...> --json --race race.json > merged.json
   spp wave <epic> outcomes --gate <gate> --pr <url> --round <R> --merged merged.json --by "building race"
   ```

   That is `--gate slice` at the Slice gate and `--gate main` at the Main gate. The panel's own merge with `--verdict` still runs as its step 6 says, for the gate's verdict; this merge is the round's record.
5. **Note the round,** once per raced round:

   ```bash
   spp race note <epic> --gate <gate> --pr <url> --round <R> --head <sha> --merged merged.json \
     --review-verdict <today's verdicts> --next-verdict <review-next's verdicts> \
     [--review-tokens <n>] [--review-minutes <m>] [--next-tokens <n>] [--next-minutes <m>]
   ```

   `<sha>` is the head both reviews read. A verdict is `name=value[,name=value...]`: `spec`, `coherence` and `quality` each `pass` or `fail` as that review gave it (`review-next`'s from its `(review-next)` headings), and, where the panel ran, `panel` as its Verdict line's value without the `Verdict: ` label: `panel=MERGE`, `panel="FIX FIRST"` or `panel="HUMAN DECISION"`. Each cost flag is the sum of the usage the harness reported for that review's reviewer runs in the round, its verifiers or Personas included (`CLAUDE-CODE.md` says where to read it); leave a flag out when the harness reported none.
6. **Mark the last round's findings.** When `R` is above 1, mark what the fix settled on round `R-1`'s entry, as Fixed below says: `spp wave <epic> outcomes --gate <gate> --pr <url> --round <R-1> --set <id>=fixed[,<id>=fixed...] --by "building race"`.
7. **Only then follow today's verdict.** At the Slice gate, run `spp next` again; it routes from today's verdicts alone. At the Main gate, read the verdict as `EPIC.md`'s Main gate does.

## What the author gets

Every entry of `merged.json` is one finding, raised by one review, with its own `severity`, `file`, `line`, `title`, `body` and, for a `review-next` one, `verify` when a verifier answered it. Where the two reviews raised findings at one place, today's is `both` and lists review-next's ids in `next`, and each of those is its own `review-next` entry naming today's in `shares`. A finding is **sendable** by its own `source` and `severity`, never by its pair's:

- `review` or `both`: when it is Critical or Important.
- `review-next`: when it is Critical or Important and its verifier's answer is not `REFUTED`, whether or not it `shares` a place. A refuted one is recorded and never sent.

Each sendable finding is its own line, in its own words: its id and source (with `shares F<n>` for a `review-next` finding that has one), then its severity, `file:line`, title and body. So a Minor `both` finding is not sent, while a sendable `review-next` finding at its place is, and an Important `both` finding and a Critical one at its place are two lines:

```text
F1 [review] · Important · src/import.ts:40 · <title> · <body>
F2 [both] · Important · src/parse.ts:10 · <title> · <body>
N4 [review-next, shares F2] · Critical · src/parse.ts:12 · <title> · <body>
N3 [review-next] · Important · src/write.ts:88 · <title> · <body>
```

Today's review can fail on a Critical or Important finding that `merged.json` does not hold, because step 3 takes only the comment's finding lines that name a `file:line`: a promoted ponytail finding, listed in the Ponytail comment, or a failing CI run. Each such finding that today's review returned is sendable too, as one line opening with `[review]`, then the finding as `review` returned it, verbatim.

- **Today's verdict passes.** No fix round runs and no worker is sent anything. At the Slice gate the pull request merges on `spp next`'s `merge`; at the Main gate the user gets the report and `building` stops, as `EPIC.md` says. List `review-next`'s sendable findings to the user, each with its id and marked `review-next`: in the next message at the Slice gate, in the report at the Main gate. They stay on record as `confirmed` or `raised`.
- **Today's verdict fails.** The fix round is `EPIC.md`'s with one change: the one message to the worker holds every sendable line above, those from `merged.json` and those `review` returned beyond it, in place of today's findings alone. A dead worker's waiting line lists the same lines. At the Main gate the same lines go to the owning workers by Files owned, as `EPIC.md`'s Main gate routes them, and its limit of two fix rounds stands.
- **`review-next` could not be started, or returned no final reply.** A reviewer that could not be started counts at once; one with no final reply counts only after it was asked once for it and still returned none. Run the round unraced: today's review alone, no `--race` merge, no outcomes entry, no `spp race note`, and one line to the user saying the race did not run on that pull request. Nothing waits on `review-next`.

## Fixed

After a fix round the new head is gated again, raced when its action says so, and step 6 of that round marks what the fix settled. Only findings whose own line was in the message to a worker are marked, each by its own id: an `N<n>` that shares a sent `F<n>`'s place but was not sendable itself is not marked. `dismissed` stays a person's call.

- **An `F<n>`** (`review` or `both`) is `fixed` when today's re-review answers `ADDRESSED` for it: the `ADDRESSED` line at its `file:line` in `review`'s scoped re-review, or the panel recheck's `ADDRESSED` for that id. Where today's side read the pull request whole again and gives no such answer (the single `review` at the Main gate), it is `fixed` by the `N<n>` rule below, read against today's new findings.
- **An `N<n>`** (a `review-next` finding, sharing a place or not) is `fixed` only when both of these hold:
  1. **The fix changed lines at its place.** First run `git diff --name-status -M <round R-1's head> <round R's head> -- <its file>`: when it shows the file deleted (`D`) or renamed (`R...`), the fix did not change it in a way this rule can read, so it is not `fixed`. Otherwise run `git diff --unified=0 <round R-1's head> <round R's head> -- <its file>`. Each hunk header `@@ -a,b +c,d @@` says the fix changed the old file's lines `a` to `a+b-1`, or, when `b` is 0, added lines just after line `a`. A count left out, as in `@@ -40 +40 @@`, is 1. The finding's place is its line, five lines either side. The fix changed it when any hunk's old lines (or, for an added-only hunk, line `a`) fall in that window. No hunk in its file, or none in the window, means the fix did not change it.
  2. **Round `R`'s `review-next` no longer raises it.** Its findings hold none in the same file within five lines of the old finding's line, and none anywhere, in any file, with the same title, case and punctuation ignored, so a finding raised again under a moved file still counts as raised.

  When either fails, the finding's outcome stays as it was recorded. Every return-mode run is a whole first review, so a quiet new round alone says only that one run missed it.
- **A finding the new round still raises** keeps its outcome and comes back as a finding of round `R`. In a round where `review-next` did not run, no `N<n>` is marked.

Round `R-1`'s findings are in its `merged.json`, or, in a session that did not run that round, in its entry on the wave comment. Round `R-1`'s head is the one its step 1 read. A session that did not run that round and cannot tell its head marks no `N<n>`, and no `F<n>` by the `N<n>` rule.
