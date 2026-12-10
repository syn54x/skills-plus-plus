> **Experimental.** `review-next` may change or be removed in a later release.

## What it does

`review-next` reviews one pull request with a fresh reviewer that never saw the author's reasoning, and gives the same verdicts [review](review.md) gives: Spec and Quality on a slice or a fix, and Spec, Coherence and Quality on an Epic's pull request. Each Critical and Important finding then goes to its own fresh verifier, which sees only that finding, the head and the diff, and tries to refute it. A finding counts against a verdict only once its verifier confirms it; a refuted one stays on the comment as a `REFUTED` line.

It decides no gate. It writes no verdict Marker and records no outcomes, its verdict headings carry its name (`## Spec (review-next): PASS`), and every comment it posts opens with `review-next (experimental): this review decides no gate.`, so nobody takes it for the review that does decide.

## When to reach for it

Type `/review-next <pull request>`, or the agent starts it when you ask for `review-next` by name. `building` starts it on its own at a gate the repo races, in **Review race** mode: there it runs beside [review](review.md) on the same pull request, posts nothing and hands its findings back, and both reviews' findings go to the author.

| Your situation | Use |
| --- | --- |
| A pull request that needs its verdicts, and a gate to pass | [review](review.md) |
| A second opinion whose findings are checked before they count | `review-next` |
| A pull request to main read from many angles | [review-panel](review-panel.md) |

[ask-spp](ask-spp.md) routes between every skill when the right one is unclear.

## The Verify pass

The verifier is a fresh read-only reviewer on the reviewer's model. It is given one finding, the head checkout and the diff, and nothing else: not the ticket, not the other findings, not the reviewer's draft. It answers `CONFIRMED` or `REFUTED` with the line or command that settled it. A doubt counts as confirmed, so the pass can drop a false alarm but never a real defect it could not disprove. Minor findings are not sent, since they never fail a verdict.

The comment ends with a tally, for example `Verify pass: confirmed 1, refuted 2`.

## It's working if

- Every comment it posts opens with the experimental line, and its headings read `(review-next)`.
- A finding the code disproves appears as a `- REFUTED` line with its evidence, and fails no verdict.
- Your gate still passes or fails on [review](review.md)'s verdict alone.
