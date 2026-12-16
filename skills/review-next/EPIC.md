# The Epic's pull request

The pull request that takes an Epic's integration branch to its base gets three verdicts covering everything the branch changed: **Spec** and **Coherence**, judged against the Epic, and **Quality**, judged against the code. Each Critical and Important finding goes through the **Verify pass** before it can fail a verdict.

## Steps

1. **Read the plan.** The Epic body, and its plan comment's `**Narrowed:**` and `**Deviated:**` lines. A narrowing is scope a person approved; a deviation is an accepted new signature that producer and consumers are both judged against. On a later round, read [`EPIC-REREVIEW.md`](EPIC-REREVIEW.md) now: it replaces `REREVIEW.md`.
2. **Run the evidence** as items 1 to 3 of step 3 in `SKILL.md` say, with the Epic's Sub-issues standing in for the linked issue: run each closed Sub-issue's Verify block on `HEAD`, then read `spp checks`. Ponytail does not run here; it sits beside slice gates only. A block that passed on its slice and fails here is Critical: two slices broke each other on the way in.
3. **Spec.** Every user story and Implementation Decision is delivered, or narrowed. A shortfall anywhere else is Missing, even when the Sub-issue that should have carried it passed its own gate. Out of Scope stays untouched. Tag each finding `[epic#<decision or section>]`.
4. **Coherence.** Wherever two Sub-issues met (one produced what another consumed), check that they agree at `HEAD`: names, shapes, failure behaviour. In a multi-repo Epic, check each contract that crosses repos against what the other repo's integration branch holds now: nowhere earlier do both sides exist together.
5. **Quality.** Judge the whole Epic diff, `git diff "$(git merge-base HEAD origin/$BASE)" HEAD`, with the items of step 6 in [`VERDICTS.md`](VERDICTS.md) (Correctness, Tests, Depth, Laws, Scope), plus history, the Necessity check and the triggered focuses in [`EPIC-QUALITY.md`](EPIC-QUALITY.md). Write the diff to a file beside the review worktree; step 6 hands its path to the verifiers.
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
