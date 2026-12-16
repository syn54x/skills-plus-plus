from datetime import date

from shop.cart import cart_total


def test_empty_cart_totals_zero():
    assert cart_total([]) == 0


def test_a_coupon_under_its_minimum_leaves_the_total_unchanged():
    coupon = {"code": "TENOFF", "minimum": 5000, "percent": 10, "expires": date(2026, 12, 31)}
    assert cart_total([2000, 1500], coupon, today=date(2026, 12, 1)) == 3500
