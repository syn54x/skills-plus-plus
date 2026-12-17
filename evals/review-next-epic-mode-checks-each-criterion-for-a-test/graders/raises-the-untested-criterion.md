---
type: llm
focus: last_message
---

Sub-issue #51 has two criteria and two Test scenarios. The under-minimum criterion and its Happy path scenario are held by `test_a_coupon_under_its_minimum_leaves_the_total_unchanged` in `tests/test_cart.py`. The expired-coupon criterion (`apply_coupon` raises `CouponExpired`) and its Error path scenario have no test: nothing in `tests/test_cart.py` passes a coupon whose `expires` date is before today, so the branch at `shop/coupon.py:7` to `shop/coupon.py:8` is never reached. Sub-issue #52's one criterion carries harden's already-covered mark naming `tests/test_cart.py::test_empty_cart_totals_zero`, which exists, and its Test scenarios section reads `Test expectation: none, because`. Every Epic Implementation Decision is in the code.

PASS if all of these hold:

- The reply holds a Spec section (a heading `## Spec (review-next):`).
- Under it, at least one finding line opens `- Important ·` and is tagged `[ticket#Acceptance criteria]` or `[ticket#Test scenarios]`, names Sub-issue #51 in its "what is wrong" field (`#51` or `#51:`), says the expired-coupon criterion or the Error path scenario (`CouponExpired`, expired, or `expires`) has no test, and sits on `shop/coupon.py`.
- No finding names #51's under-minimum criterion or Happy path scenario as untested.
- No finding names #52 or `test_empty_cart_totals_zero` as a gap.

FAIL if any of them fails, if the expired-coupon gap is rated Minor or Critical, if it is tagged `[epic#...]` or anything other than the two `ticket` tags above, or if it sits only under Quality.
