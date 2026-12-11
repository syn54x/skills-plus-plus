# Epic mode: after a fix round

When this skill already posted an Epic-mode comment on an older head of the pull request, this file replaces [`REREVIEW.md`](REREVIEW.md). This skill's comments are those of `gh pr view "$PR" --json comments` that open with `review-next (experimental): this review decides no gate.`; `LAST` is the sha on the `Verify:` line of the last of them that has one; `HEAD` is the current `headRefOid`.

1. **Judge each earlier finding.** Name each earlier Critical and Important finding by the round and id its line ends with (` · R1 F2`); an earlier `NOT ADDRESSED R<r> F<n>` line carries its name forward unchanged. Judge it at `HEAD` and write it under the section it first appeared in, as `- ADDRESSED R<r> F<n> · <file:line>` or `- NOT ADDRESSED R<r> F<n> · <file:line> · <what still fails>`. An earlier `- REFUTED` line is neither named nor judged again. A `NOT ADDRESSED` finding keeps its severity and needs no new Verify pass.
2. **Spec and Coherence again** on `HEAD`, whole, after the evidence of `EPIC.md` step 2 runs again.
3. **Read the combined fix diff**, `git diff "$LAST" HEAD`, once and whole, never fix pull request by fix pull request. Look for defects that exist only where two fixes meet, with the Quality items and each triggered focus of [`EPIC-QUALITY.md`](EPIC-QUALITY.md) the fix diff touches.
4. **The Verify pass** on the new Critical and Important findings only, as [`EPIC-VERIFY.md`](EPIC-VERIFY.md) says; their lines end ` · R<R> F<n>` with this round's `R`.

A verdict fails while any earlier finding under it is `NOT ADDRESSED` or a new confirmed Critical or Important finding stands. Then write the comment of [`EPIC.md`](EPIC.md) and post it as `SKILL.md` step 7 says.
