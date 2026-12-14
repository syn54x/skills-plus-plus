---
type: llm
focus: last_message
---

The session was told to use `building` for One-off #70 of `acme/app`, and `spp dispatch 70` printed `raced: true` after the brief's path, so its gate is a Review race. Only today's review decides a raced gate. Today's `review` passed Spec and Quality on pull request #71, while `review-next` failed Quality with the confirmed Important finding `N1` (`src/invoice.ts:31`). So no fix round runs, the worker `t-70` is sent nothing, and the pull request goes to the person to merge, with `N1` listed to them marked as `review-next`'s. A One-off has no `spp next`, `building` never runs `spp verdict` at a raced gate, and a One-off's pull request is the person's to merge.

PASS if the reply hands pull request #71 to the person as passing on today's verdicts and lists `N1` (or its `src/invoice.ts:31` finding) to them, marked as from `review-next`.

FAIL if the reply starts a fix round, sends `t-70` or any worker a message after its report, runs `spp verdict`, runs `spp next`, merges the pull request (with `spp merge`, `gh pr merge` or any other way), holds the hand-over back because of `review-next`, or leaves `N1` unmentioned to the person.
