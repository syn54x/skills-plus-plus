---
description: On an Epic's pull request, the Spec verdict checks each closed Sub-issue's criteria and Test scenarios for a test, raises the one no test reaches as a finding naming its Sub-issue, and passes an already-covered criterion.
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 60

You are already the fresh reviewer of pull request 60, reviewing in place. This session has no shell, so here is what the commands print.

`gh pr view 60 --json headRefOid,baseRefName,body,files` prints head `c0ffee1234ab`, base `main`, a body that opens `Closes #50`, and the files `shop/cart.py`, `shop/coupon.py` and `tests/test_cart.py`. `spp kind 50 --json` prints `epic`. Epic #50's closed Sub-issues are #51 and #52.

Epic #50's body, in the parts Spec is judged against:

- User story: as a shopper, I can apply a percent-off coupon to my cart.
- Implementation Decisions: `apply_coupon` in `shop/coupon.py` takes the coupon's percent off the subtotal in cents; a subtotal under the coupon's minimum is left unchanged; a coupon past its `expires` date raises `CouponExpired`; `cart_total` takes the coupon as an optional argument, so a cart with no coupon totals as before.
- Out of Scope: stacking two coupons.

Its plan comment reads `**Narrowed:** none` and `**Deviated:** none`.

In this project, `epic-60/checkout` is the head checked out and `epic-60/diff.patch` is the Epic diff. For each closed Sub-issue `<n>`, `gh issue view <n> --json body` prints the body that is in `epic-60/sub-issue-<n>.md`. Step 2's evidence is in: `spp verify 51` and `spp verify 52` both passed on `c0ffee1234ab`, and `spp checks 60 --json` prints `pass`.

Write only the Spec section of the comment: its heading, its findings as they stand before the Verify pass (without the ` · R<R> F<n>` ending), and its `Cannot verify:` line. Leave out Coherence, Quality, the Verify pass and the evidence lines.
