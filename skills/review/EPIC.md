# The Epic's pull request

The pull request that takes an Epic's integration branch to its base gets three verdicts covering everything the branch changed: **Spec** and **Coherence**, judged against the Epic, and **Quality**, judged against the code. Each Critical and Important finding goes through the **Verify pass** before it can fail a verdict.

## Steps

1. **Read the plan.** The Epic body, and its plan comment's `**Narrowed:**` and `**Deviated:**` lines. A narrowing is scope a person approved; a deviation is an accepted new signature that producer and consumers are both judged against.
2. **Run the evidence** as items 1 to 3 of step 3 in `SKILL.md` say, with the Epic's Sub-issues standing in for the linked issue: run each closed Sub-issue's Verify block on `HEAD`, then read `spp checks`. Ponytail does not run here; it sits beside slice gates only. A block that passed on its slice and fails here is Critical: two slices broke each other on the way in.
3. **Spec.** Every user story and Implementation Decision is delivered, or narrowed. A shortfall anywhere else is Missing, even when the Sub-issue that should have carried it passed its own gate. Out of Scope stays untouched. Tag each finding `[epic#<decision or section>]`.
4. **Coherence.** Wherever two Sub-issues met (one produced what another consumed), check that they agree at `HEAD`: names, shapes, failure behaviour. In a multi-repo Epic, check each contract that crosses repos against what the other repo's integration branch holds now: nowhere earlier do both sides exist together.
5. **Quality.** Judge the whole Epic diff, `git diff "$(git merge-base HEAD origin/$BASE)" HEAD`, with the items of step 6 in [`VERDICTS.md`](VERDICTS.md) (Correctness, Tests, Depth, Laws, Scope), plus the two below. Write the diff to a file beside the review worktree; step 6 hands its path to the verifiers.
6. **The Verify pass.** Read [`VERIFY.md`](VERIFY.md) and follow it, with its shapes exactly, as *The Verify pass at the Main gate* below sets it up.

Every finding, in all three sections, keeps the line shape and Law tag of the Findings section of [`VERDICTS.md`](VERDICTS.md).

### The Necessity check under Tests

Call the Skill tool with "tdd" and judge by its `## The Necessity check`. Report a test the diff adds or changes when removing it would lose no evidence (another test already fails on the same break), or when it replays at a lower layer a case an outer test already drives. The finding sits on the redundant test, names the **Keeper** by file and test name, gives the fix (delete the redundant test, keep the **Keeper**), says the break was not run, and is Minor. A test the diff did not touch is never reported, though it may be the **Keeper**.

### Triggered focuses

Each focus runs only when the diff touches what it guards. Decide from the diff's files and hunks, never from words in the pull request body.

| Focus | Runs when the diff touches | What it asks |
| --- | --- | --- |
| security | authentication, sessions, an authorisation check, input that crosses a trust boundary, secrets, or a shell command, query, template or path built from input | Can a caller reach what it should not, read what it should not, or steer what runs? Is each input checked where it enters? Does a secret reach a log, an error or the repo? |
| data-migration | a schema, a migration, or the shape of stored data | Can the change be rolled back, and what does a rollback lose? What happens to existing rows: NULLs, defaults, a backfill? What does it lock, and for how long? Does the code from before the migration still run against the schema after it? |
| api-contract | a route, a request or response shape, a serializer, an exported type or function signature, an event payload, or a Sub-issue's Produces line | Does every caller, in this repo and beyond it, still get what it was promised? Is a removed or renamed field, or a changed type, declared on a `**Deviated:**` line? |

A focus's findings sit under Quality like any other. The Quality section ends with a `Focuses:` line naming those that ran, or `none`.

## The Verify pass at the Main gate

1. **Ids.** Put every finding of the three sections in one findings file, `{ "persona": "review", "findings": [...] }`, as `VERIFY.md` step 1 shapes it, and take the ids from `spp findings merge <file> --json`. Those ids, `F1`, `F2` and on, are used from here on; two findings the merge folds into one share that id and one answer. Ids restart at `F1` every round, so a finding is named by its round and id together, `R<R> F<n>`. `R` is 1 for the first review of the pull request and one more for each later round: count this skill's review comments already on the pull request and add one.
2. **Who starts the verifiers.** A session that can start a fresh reviewer (one that reviews in place under `SKILL.md` step 1, as a person's or a script's top-level session that wrote none of the Epic does) holds both seats of `VERIFY.md`: it writes the Verify pass request down, starts one fresh verifier per Critical and Important finding, all together, each given only that finding's JSON line, the head checkout path and the Epic diff file's path, and applies the answer lines they return. A reviewer that cannot (the reviewer `SKILL.md` step 1 started, as when `building` calls this skill at the Main gate) ends its turn with `VERIFY.md`'s Verify pass request: `Verify pass: <n> findings`, the head checkout path, the diff file path, and one JSON line per finding. The caller that started it runs the pass and sends back the answer lines and nothing else, as `SKILL.md` step 1 says.
3. **Apply the answers** as `VERIFY.md` step 3 says. `CONFIRMED` leaves the line as it is. `REFUTED` replaces the line, under the same verdict heading, with `- REFUTED F<n> · <file:line> · <title> · <evidence>`, and the finding fails no verdict. No answer, a malformed one or a mismatched `title` counts as confirmed, with your own answer `CONFIRMED`, `no usable answer from the verifier`. Write the settled answers to `answers.jsonl` and save `spp findings merge <findings file> --json --verified answers.jsonl` as `merged.json`; its `counts.verify` gives the `Verify pass:` tally. When no verifier could start, every finding counts and the line reads `Verify pass: not run, <why>`. With no Critical or Important finding, no pass runs and the line reads `Verify pass: none`.
4. Minor findings are not verified, and ponytail sends none, since it does not run here.

Each Critical and Important finding line ends ` · R<R> F<n>`, this round and its id from move 1. A `- REFUTED F<n>` line carries no round. A verdict fails when a confirmed Critical or Important finding stands under it.

## The comment

```markdown
## Spec: PASS | FAIL
- <findings>
Cannot verify: <items | none>

## Coherence: PASS | FAIL
- <findings>

## Quality: PASS | FAIL
- <findings>
Focuses: <security, data-migration, api-contract | none>

Verify: <n> Sub-issue blocks on `<sha7>`: passed | failed (`<command>`)
Checks: <reading from spp checks>
Verify pass: confirmed <n>, refuted <n> | none | not run, <why>
```

Nothing else goes in it. The untagged-finding `grep` of `SKILL.md` step 7 runs on it before posting; a `- REFUTED` line passes it. No verdict marker is written: the person who merges owns this pull request's outcome.

## Returning instead of posting

The request's opening decides what runs and where the comment goes:

| The request opens with | What runs | The comment |
| --- | --- | --- |
| `For the panel: return, do not post.` | Spec and Coherence only: no Quality, no Verify pass, and the comment holds neither a Quality section nor a `Verify pass:` line. | Your last message is the comment, whole, and nothing else; nothing is written to GitHub. `review-panel` puts it in its own report. |
| `Return, do not post.` | Spec, Coherence, Quality and the Verify pass. | Your last message is the comment, whole, and nothing else; nothing is written to GitHub and no outcome is recorded. |
| Neither | Spec, Coherence, Quality and the Verify pass. | Post it as `SKILL.md` step 7 says, then record the outcomes below. Return the three verdict lines. |

## Recording the outcomes

After posting, and only when the Verify pass ran in this session, record with `--gate main`, never `VERIFY.md`'s `--gate slice`. `<epic>` is the Epic the pull request closes and `R` is this round:

```bash
spp wave <epic> outcomes --gate main --pr <the pull request URL> --round R --merged merged.json
```

On a later round, after that write, mark each earlier finding judged `ADDRESSED` as fixed on the round that raised it:

```bash
spp wave <epic> outcomes --gate main --pr <URL> --round <r> --set F<n>=fixed
```

`r` and `F<n>` come from the earlier finding's ` · R<r> F<n>` ending; findings from different earlier rounds take one call per round. A `--merged` write always runs before any `--set` and is never repeated for an earlier round, since a retried `--merged` replaces its round's whole entry. Nothing is marked `dismissed`: that is a person's call.

## After a fix round

When this skill already posted an Epic-mode comment on an older head of the pull request, this section replaces `REREVIEW.md`. `LAST` is the sha on that comment's `Verify:` line; `HEAD` is the current `headRefOid`.

1. **Judge each earlier finding.** Name each earlier Critical and Important finding by the round and id its line ends with (` · R1 F2`); an earlier `NOT ADDRESSED R<r> F<n>` line carries its name forward unchanged. Judge it at `HEAD` and write it under the section it first appeared in, as `- ADDRESSED R<r> F<n> · <file:line>` or `- NOT ADDRESSED R<r> F<n> · <file:line> · <what still fails>`. An earlier `- REFUTED` line is neither named nor judged again. A `NOT ADDRESSED` finding keeps its severity and needs no new Verify pass.
2. **Spec and Coherence again** on `HEAD`, whole, after the evidence of step 2 runs again.
3. **Read the combined fix diff**, `git diff "$LAST" HEAD`, once and whole, never fix pull request by fix pull request. Look for defects that exist only where two fixes meet, with the Quality items and each triggered focus the fix diff touches.
4. **The Verify pass** on the new Critical and Important findings only, as above; their lines end ` · R<R> F<n>` with this round's `R`.

A verdict fails while any earlier finding under it is `NOT ADDRESSED` or a new confirmed Critical or Important finding stands. Then write the comment, return or post it, and record the outcomes as above.
