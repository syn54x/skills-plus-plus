from shop.cart import cart_total


def test_a_coupon_code_over_its_minimum_takes_its_percent_off():
    assert cart_total([4000, 3000], "TENOFF") == 6300


def test_a_coupon_code_under_its_minimum_leaves_the_total_unchanged():
    assert cart_total([2000, 1500], "TENOFF") == 3500


def test_an_unknown_coupon_code_leaves_the_total_unchanged():
    assert cart_total([4000, 3000], "NOPE") == 7000
