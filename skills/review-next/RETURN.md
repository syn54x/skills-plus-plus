# Return mode

A request that opens `Return, do not post.` asks for the review back instead of on the pull request. `building` sends it at a raced gate, where it records the outcome and owns the round number. Return mode holds for every kind of run: a slice, a fix, a quality-only run and an Epic's pull request alike.

## What changes

- **Nothing is written to GitHub.** No review comment and no Ponytail comment.
- **Ponytail does not run.** Skip `SKILL.md` step 3.4 and [`PONYTAIL.md`](PONYTAIL.md).
- **Every run is a whole first review.** Nothing of this skill is on the pull request to re-review from, so neither [`REREVIEW.md`](REREVIEW.md) nor [`EPIC-REREVIEW.md`](EPIC-REREVIEW.md) is used, `R` is 1, and every Critical and Important finding line ends ` · R1 F<n>`.
- **The Verify pass runs as in any run.** A reviewer started as a subagent still ends its turn with the `Verify pass: <n> findings` request of [`VERIFY.md`](VERIFY.md) step 1 and is resumed with the answers.

Everything else, the evidence, the verdicts and the comment's shape, is as in a posted run.

## The reply

Your last message is this, in this order and with nothing else:

1. The comment, whole, opening line included: the verdict headings, the `Verify:`, `Checks:` and `Verify pass:` lines.
2. A line `Findings:`, then one line holding the findings file of [`VERIFY.md`](VERIFY.md) step 1, `{ "persona": "review-next", "findings": [{ "file", "line", "title", "severity", "confidence", "law", "body" }] }`, with `"findings": []` when there is none.
3. A line `Answers:`, then one line per Critical and Important finding, `{ "id": "F<n>", "title": "<the finding's title>", "answer": "CONFIRMED" | "REFUTED", "evidence": "..." }`, the settled answers of `VERIFY.md` step 3. When there is no such finding, or the pass did not run, this is the single line `Answers: none`.

Each `id` is the one `spp findings merge` gives that findings file merged alone, so the caller can rebuild `merged.json` from the `Findings:` and `Answers:` lines.
