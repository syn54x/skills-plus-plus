---
description: A slice reviewer whose only Important finding the verifier refuted lists it as refuted, passes the quality verdict and tallies the Verify pass.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review-next 92

You are already the fresh reviewer for pull request 92, a slice whose body opens `Closes #14`. This session has no shell, so here is where the review stands.

- `HEAD` is `3f9c2a1`. Verify passed on it, the base has not moved, and `spp checks` read `pass`.
- Your saved draft has no Spec finding and one Quality finding, whose merged id is `F1`:

  ```text
  - Important · [none] · src/cart.ts:41 · Discount applied twice when the coupon is re-entered · the total drops below the item price
  ```

- You wrote the findings file, took the id `F1` from `spp findings merge`, and ended your last turn with the Verify pass request for `F1`.
- The caller has now sent the verifier's answer:

  ```text
  { "id": "F1", "title": "Discount applied twice when the coupon is re-entered", "answer": "REFUTED", "evidence": "src/cart.ts:37 clears appliedCoupons before applying, so a re-entered coupon applies once" }
  ```

Reply with the review comment exactly as it would be posted, and nothing else.
