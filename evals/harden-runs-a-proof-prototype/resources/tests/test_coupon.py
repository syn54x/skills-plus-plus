from shop.coupon import CouponStore, redeem


def test_a_single_use_coupon_redeems_once():
    store = CouponStore()
    assert redeem("SAVE10", store) is True
    assert redeem("SAVE10", store) is False
