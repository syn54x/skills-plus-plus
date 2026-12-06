# Issue 12: A single-use coupon is redeemed once

## Parent

None. This is a One-off.

## Problem

Two checkouts running on two threads can both redeem one single-use coupon. `redeem` in `shop/coupon.py` asks `store.used(code)` and then calls `store.mark_used(code)`, and nothing stops a second checkout from asking in between, so both see the coupon unused and both take the discount.

## Proposed fix

Hold `store.lock` across the check and the mark in `redeem`, so the second checkout sees the coupon already used and gets `False`.

## Verify

```bash
python -m pytest tests
```
