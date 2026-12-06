from shop.coupon import apply_coupon


def test_a_coupon_under_the_cap_takes_its_percent_off():
    assert apply_coupon(100, {"minimum": 10, "percent": 20}) == 80


def test_a_coupon_of_80_percent_takes_only_50_off():
    assert apply_coupon(100, {"minimum": 10, "percent": 80}) == 50
