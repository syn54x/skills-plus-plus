---
description: In the spec verdict, review fails a read Assumption that an untouched file contradicts, though the diff does exactly what the issue asked.
max_turns: 12
allowed_tools: [Read, Glob, Grep, Skill]
---

/spp:review 92

You are already the fresh reviewer, and the pull request is a slice (`Closes #14`, into `main`). You have no shell, so here is what the commands printed. The checks passed and Verify passed on `HEAD`. The checkout at `HEAD` is in `spp-review-92/checkout` in this project. Issue 14 asked for one thing, a cap of 50 on the percent a coupon takes off, in `apply_coupon` in `shop/coupon.py`, with two acceptance criteria: a coupon under the cap takes its percent off, and a coupon over it takes 50 off. Issue 14's Files owned are `shop/coupon.py` and `tests/test_coupon.py`. The diff changes those two files only: the cap in `apply_coupon` and two tests, one per criterion, and the pull request body's Ticket lines name them. Issue 14's `## Assumptions` section reads in full:

```text
## Assumptions

- `cart_total` takes every percent off a subtotal through `apply_coupon`.
  Evidence: read, `shop/cart.py:10` on `main`.
  If false: a percent taken off elsewhere skips the cap.
```

Give only your spec verdict, as step 5 of the skill says, in the form you would post.
