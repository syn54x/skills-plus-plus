from shop.coupon import apply_coupon, find_coupon


def cart_total(items, code):
    """Sum the item prices in cents, then apply the coupon the code names."""
    return apply_coupon(sum(items), find_coupon(code))
