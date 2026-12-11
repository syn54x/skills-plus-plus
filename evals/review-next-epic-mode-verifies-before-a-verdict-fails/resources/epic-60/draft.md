review-next (experimental): this review decides no gate.

## Spec (review-next): PASS
- none
Cannot verify: the bulk-discount threshold the billing service applies to the same carts

## Coherence (review-next): PASS
- none

## Quality (review-next): FAIL
- Critical · [none] · shop/cart.py:6 · cart_total divides by zero on an empty cart · checkout raises ZeroDivisionError for a shopper whose cart is empty · guard the empty cart before dividing · R1 F1
Focuses: none

Verify: 2 Sub-issue blocks on `c0ffee1`: passed
Checks: pass (3 runs)
