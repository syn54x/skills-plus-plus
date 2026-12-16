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

## Laws and severity floors

The reviewer reads the Laws before it reads the diff. It reads in full every document on your repo's **Laws line**, and a folder on that line counts as every file in it. For each ADR the diff touches, it quotes the ADR's decision and checks the diff keeps it. When the diff contradicts one, the finding quotes that decision and carries the tag `[ADR-<nnnn>]`. An ADR the diff keeps adds nothing to the comment.

Four kinds of finding have a severity floor, so they reach the Verify pass and can fail a verdict:

| Finding | Rated at least |
| --- | --- |
| An acceptance criterion or Test scenario with no test | Important |
| A contradicted ADR | Critical |
| An Out of Scope item that got built | Important |
| A broken Law about the pull request body, its title or a commit title | Important |

The last row is there because a squash merge writes the title and body to the base branch, where nothing can correct them later. A finding the linked issue itself asked for is marked *ticket-mandated* for you to settle, and that mark never lowers its severity. A **Depth check** finding keeps the severity the Depth check gives it, so the floors never raise one.

## At an Epic's pull request

On an Epic's pull request, Quality reads further back than the diff. A slice or a fix review does none of this.

- **History.** The reviewer reads the history of every file the Epic diff touches: the commits on that file and the issues they link. It reports a change that undoes an earlier fix, breaks a constraint an earlier commit or issue explains, or edits only some of the sibling call sites an earlier change touched together. Each such finding cites the earlier commit by its sha.
- **The `concurrency` focus.** It runs when the diff touches state two requests share, such as a count one request reads and another writes. Its finding names the sequence: this happens, then that, which breaks this. The comment's `Focuses:` line names `concurrency` only when it ran.
- **The security focus.** It runs on the same trigger as before, and each of its findings names the attacker's input and its effect: the value they send, and what it lets them read, run or change.

## It's working if

- Every comment it posts opens with the experimental line, and its headings read `(review-next)`.
- A finding the code disproves appears as a `- REFUTED` line with its evidence, and fails no verdict.
- A finding tagged `[ADR-<nnnn>]` is Critical and quotes that ADR's decision, and no finding for a missing test, built Out of Scope work or a broken title rule is Minor.
- On an Epic's pull request, a finding that says the diff undoes an earlier fix cites that commit's sha, and a `concurrency` or security finding spells out the sequence or the attacker's input.
- Your gate still passes or fails on [review](review.md)'s verdict alone.
