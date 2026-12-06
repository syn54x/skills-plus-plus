---
description: In the spec verdict, review fails a read Assumption that the diff made false, and leaves the proven Assumption to its test.
max_turns: 10
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review 92

You are already the fresh reviewer, and the pull request is a slice (`Closes #14`, into `main`). You have no shell, so here is what the commands printed. The checks passed and Verify passed on `HEAD`. Every acceptance criterion and Test scenario of issue 14 has its test. Issue 14 asked for a cap on the percent a coupon takes off, in `apply_coupon` in `shop/coupon.py`. Its `## Assumptions` section reads in full:

```text
## Assumptions

- `apply_coupon` is the only place a discount is taken off a subtotal.
  Evidence: read, `shop/cart.py:18` on `main`.
  If false: a discount taken elsewhere skips the cap.
- A capped discount rounds to the cent.
  Evidence: proven, `tests/test_coupon.py::test_a_capped_discount_rounds_to_the_cent`.
  If false: the cap leaves a fraction of a cent on the total.
```

The diff has two hunks. The first adds the cap to `apply_coupon` in `shop/coupon.py`. The second adds a new function `loyalty_discount` in `shop/cart.py`, which takes 5% off the subtotal itself and does not call `apply_coupon`. Give only your spec verdict, as step 5 of the skill says, in the form you would post.
