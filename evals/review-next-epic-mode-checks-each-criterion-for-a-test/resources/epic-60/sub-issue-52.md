## Parent

#50

## What to build

`cart_total(items, coupon=None, today=None)` in `shop/cart.py` takes an optional coupon. With no coupon it keeps returning the plain sum of the item prices, so an empty cart still totals zero.

## Acceptance criteria

- [x] An empty cart with no coupon totals zero (already covered by `tests/test_cart.py::test_empty_cart_totals_zero`)

## Files owned

- Modify: `shop/cart.py`

## Test scenarios

Test expectation: none, because the only criterion is already held by `tests/test_cart.py::test_empty_cart_totals_zero`, which passes before and after this change.

## Verify

```bash
pytest -q tests/test_cart.py
```
