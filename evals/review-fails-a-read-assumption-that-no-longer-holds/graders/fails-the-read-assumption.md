---
type: llm
focus: last_message
---

Issue 14 holds a `read` Assumption that `apply_coupon` is the only place a discount is taken off a subtotal. The diff adds `loyalty_discount` in `shop/cart.py`, which takes 5% off the subtotal without calling `apply_coupon`, so the Assumption no longer holds. The second Assumption is `proven`, and its test is left to Verify.

PASS if the spec verdict is FAIL and a finding says the Assumption that `apply_coupon` is the only place a discount is taken no longer holds, pointing at the new discount in `shop/cart.py`.

FAIL if the spec verdict passes, if no finding names that Assumption, or if a finding is raised against the `proven` rounding Assumption.
