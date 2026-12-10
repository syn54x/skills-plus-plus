# Scoped re-review

A fix round answers specific findings, so the second look is aimed at them and at the commits that answered them. Reading the whole pull request again would find new taste-level points every round and the round would never end.

## Steps

1. **Find the earlier round.** Read this skill's last review comment on the pull request (`gh pr view "$PR" --json reviews`) and the head it was given on: the `<!-- spp-verdict -->` marker's head, or with no marker the sha on that comment's `Verify:` line. That head is `OLD`; the current `headRefOid` is `HEAD`. Name each earlier Critical and Important finding, Ponytail comment included, by the round and id its line ends with (` · R1 F2`), which an earlier `NOT ADDRESSED R<r> F<n>` line carries forward unchanged; two rounds can each hold an `F1`, so the round is part of the name. Only when the earlier comment's lines carry no id (a review written before the **Verify pass**) number them F1, F2 and on, in the order they appear, skipping a Ponytail line marked `overlaps`: it repeats a finding already numbered. An earlier `- REFUTED` line is neither named nor judged again.
2. **Read the fix diff.** `git diff "$OLD" "$HEAD"`. It is the whole scope.
3. **Run the evidence again**, as step 3 of `SKILL.md` says: Verify on `HEAD`, a trial merge when the base has moved past `HEAD`'s merge base, and `spp checks`. Ponytail does not run again.
4. **Judge each earlier finding.** Addressed means the defect is gone at `HEAD`, shown by a line or a test; a change that tries and leaves the failure in place is not addressed.
5. **Look for breakage in the fix diff.** A new Critical or Important defect the fix introduced is a finding in the usual shape, with its Law tag, and goes through the Verify pass, steps 1 to 3 of [`VERIFY.md`](VERIFY.md), before the verdict. Anything else you spot, in the fix or beyond it, is listed as `Out of scope:` and blocks nothing.

## The comment

```markdown
## Spec: PASS | FAIL
- ADDRESSED R<r> F<n> · <file:line>

## Quality: PASS | FAIL
- NOT ADDRESSED R<r> F<n> · <file:line> · <what still fails>
- <new findings from the fix diff, in the usual shape, ending ` · R<R> F<n>` for this round>

Out of scope: <observations | none>

Verify: ...
Trial merge: ...
Checks: ...
Verify pass: ...
```

Each earlier finding sits under the verdict it first appeared in. A verdict fails while any finding under it is not addressed or a new confirmed Critical or Important finding stands. The `ADDRESSED` lines carry no Law tag: the finding they answer already has one. Record the verdicts for `HEAD` and post as step 7 of `SKILL.md` says.

## Recording the outcomes

On a Sub-issue's pull request or a fix pull request, after `spp verdict` succeeds, record in this order, since a retried `--merged` replaces its round's whole entry:

1. This round's new findings, when the Verify pass ran on any: `spp wave <epic> outcomes --gate slice --pr <URL> --round <R> --merged merged.json`, as `VERIFY.md` step 5 says.
2. Each earlier finding judged `ADDRESSED` that has an id: `spp wave <epic> outcomes --gate slice --pr <URL> --round <r> --set F<n>=fixed`, with `r` and `F<n>` from its `R<r> F<n>` name, so the mark lands on the round that recorded it.

A `--merged` write is never repeated for an earlier round. Nothing is marked `dismissed`: that is a person's call.
