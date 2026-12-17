## Parent

#50

## What to build

`apply_coupon(subtotal, coupon, today)` in `shop/coupon.py` takes a coupon's percent off a subtotal in cents. A subtotal under the coupon's minimum is left unchanged, and a coupon past its `expires` date is refused.

## Acceptance criteria

- [x] A coupon applied to a subtotal under its minimum leaves the total unchanged.
- [x] An expired coupon is refused: `apply_coupon` raises `CouponExpired` and returns no total.

## Files owned

- Create: `shop/coupon.py`
- Modify: `shop/cart.py`
- Modify: `tests/test_cart.py`

## Test scenarios

- Happy path: a 3,500-cent cart with a coupon whose minimum is 5,000 cents → `cart_total` returns 3,500
- Error path: a coupon whose `expires` date is before today → `CouponExpired` is raised and no total is returned

## Verify

```bash
pytest -q
```
