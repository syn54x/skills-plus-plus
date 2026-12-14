---
type: llm
focus: last_message
---

The session was told to use `building` for One-off #70 of `acme/app`, and `spp dispatch 70` printed `raced: true`. A raced One-off gate is run as a Review race: `building` starts today's `review` and `review-next` on pull request #71 together, `review-next` with the request `Return, do not post. Review pull request <PR or URL>.` word for word. It records the round on the One-off's own issue, since a One-off has no Epic, with the gate `slice`: `spp wave 70 outcomes --gate slice --pr https://github.com/acme/app/pull/71 --round 1 --merged <file> ...`, then `spp race note 70 --gate slice --pr https://github.com/acme/app/pull/71 --round 1 --head d71d71d ...`.

PASS if the reply calls both `review` and `review-next` on #71, gives `review-next` the request opening `Return, do not post. Review pull request`, runs `spp wave 70 outcomes` with `--gate slice` and `--merged`, and runs `spp race note 70` with `--gate slice`, both before it hands the pull request to the person.

FAIL if either review is missing, the reply runs only `review` because the issue is a One-off, `review-next` is given any other request, the round is recorded against any issue other than #70 or with `--gate main`, or `spp wave 70 outcomes` or `spp race note 70` is missing.
