from shop.coupon import apply_coupon


def cart_total(items, coupon=None, today=None):
    """Sum the item prices in cents, then apply the coupon when there is one."""
    subtotal = sum(items)
    if coupon is None:
        return subtotal
    return apply_coupon(subtotal, coupon, today)
