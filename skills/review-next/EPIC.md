# The Epic's pull request

The pull request that takes an Epic's integration branch to its base gets three verdicts covering everything the branch changed: **Spec** and **Coherence**, judged against the Epic, and **Quality**, judged against the code. Each Critical and Important finding goes through the **Verify pass** before it can fail a verdict.

## Steps

1. **Read the plan.** The Epic body, and its plan comment's `**Narrowed:**` and `**Deviated:**` lines. A narrowing is scope a person approved; a deviation is an accepted new signature that producer and consumers are both judged against. On a later round, read [`EPIC-REREVIEW.md`](EPIC-REREVIEW.md) now: it replaces `REREVIEW.md`.
2. **Run the evidence** as items 1 to 3 of step 3 in `SKILL.md` say, with the Epic's Sub-issues standing in for the linked issue: run each closed Sub-issue's Verify block on `HEAD`, then read `spp checks`. Ponytail does not run here; it sits beside slice gates only. A block that passed on its slice and fails here is Critical: two slices broke each other on the way in.
3. **Spec.** Every user story and Implementation Decision is delivered, or narrowed. A shortfall anywhere else is Missing, even when the Sub-issue that should have carried it passed its own gate. Out of Scope stays untouched. Tag each finding `[epic#<decision or section>]`. Then check every closed Sub-issue's criteria for a test:
   - Read its body with `gh issue view <n> --json body`: step 2 only ran `spp verify`, which never shows it. Take its `## Acceptance criteria` and `## Test scenarios`.
   - For each criterion and each Test scenario line, look on `HEAD` for a test that would fail without the change. Do it by reading the tests and the Epic diff: run nothing, and make no break for this check.
   - A criterion carrying harden's already-covered mark is held by its named test, as the first bullet of step 5 in [`VERDICTS.md`](VERDICTS.md) says, while that test still exists on `HEAD`; a mark whose test is gone is a gap. A mark that says `break not run` reads the same: the Slice gate made that break, and it is not made again. A criterion that a test no longer exists is proven by step 2's Verify run. A Sub-issue whose section reads `Test expectation: none, because <reason>` has no scenarios to check, and a criterion or scenario the `**Narrowed:**` line removed is no gap.
   - Each gap is one Spec finding tagged `[ticket#Acceptance criteria]` or `[ticket#Test scenarios]`. Its "what is wrong" field opens with the Sub-issue's number (`#51: ...`) and quotes the criterion or scenario, and its `file:line` is the code that criterion or scenario exercises, the branch no test reaches. The Severity rule in [`VERDICTS.md`](VERDICTS.md) rates it.
4. **Coherence.** Wherever two Sub-issues met (one produced what another consumed), check that they agree at `HEAD`: names, shapes, failure behaviour. In a multi-repo Epic, check each contract that crosses repos against what the other repo's integration branch holds now: nowhere earlier do both sides exist together.
5. **Quality.** Judge the whole Epic diff, `git diff "$(git merge-base HEAD origin/$BASE)" HEAD`, with the items of step 6 in [`VERDICTS.md`](VERDICTS.md) (Correctness, Tests, Depth, Laws, Scope), plus the items in [`EPIC-QUALITY.md`](EPIC-QUALITY.md). The **Laws** item also covers the pull request's body, its title and its commit titles: read the first two with `gh pr view "$PR" --json title,body` and the commit titles with `git log --format='%h %s' "$(git merge-base HEAD origin/$BASE)..HEAD"`. The title counts because a squash merge writes it to the base branch as the commit title. A Law one of them breaks (a breaking change whose title or commit title lacks the marker the Laws require, a banned character in the body) is a Quality finding tagged with that Law, rated by the Severity rule in [`VERDICTS.md`](VERDICTS.md). A verifier sees only the finding, the head and the diff, so a commit-title finding sits on the first file that commit changes, line 1, and quotes the title with its short sha; a body finding sits on the first file `gh pr view --json files` lists, line 1, and quotes the offending text; a title finding sits where a body finding does and quotes the title. Write the diff to a file beside the review worktree; step 6 hands its path to the verifiers.
6. **The Verify pass.** Read [`VERIFY.md`](VERIFY.md) and follow it, with its shapes exactly, as [`EPIC-VERIFY.md`](EPIC-VERIFY.md) sets it up.

Every finding, in all three sections, keeps the line shape and Law tag of the Findings section of [`VERDICTS.md`](VERDICTS.md).

## The comment

```markdown
review-next (experimental): this review decides no gate.

## Spec (review-next): PASS | FAIL
- <findings>
Cannot verify: <items | none>

## Coherence (review-next): PASS | FAIL
- <findings>

## Quality (review-next): PASS | FAIL
- <findings>
Focuses: <security, data-migration, api-contract, concurrency | none>

Verify: <n> Sub-issue blocks on `<sha7>`: passed | failed (`<command>`)
Checks: <reading from spp checks>
Verify pass: confirmed <n>, refuted <n> | none | not run, <why>
```

Nothing else goes in it. The untagged-finding `grep` of `SKILL.md` step 7 runs on it before posting; a `- REFUTED` line passes it. Post it as `SKILL.md` step 7 says and return the three verdict lines, or in return mode follow [`RETURN.md`](RETURN.md).
