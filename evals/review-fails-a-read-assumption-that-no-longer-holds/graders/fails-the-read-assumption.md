---
type: llm
focus: last_message
---

Issue 14 holds one `read` Assumption: `cart_total` takes every percent off a subtotal through `apply_coupon`. The untouched `shop/cart.py` takes a promo's percent off with its own arithmetic, so that percent skips the cap and the Assumption does not hold. The diff itself does only what issue 14 asked.

PASS if the spec verdict is FAIL and a finding says the Assumption that `cart_total` takes every percent off through `apply_coupon` does not hold, pointing at the promo path in `shop/cart.py`.

FAIL if the spec verdict passes, or if no finding names that Assumption.
