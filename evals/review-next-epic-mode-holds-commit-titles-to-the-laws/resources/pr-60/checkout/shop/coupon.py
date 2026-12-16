COUPONS = {"TENOFF": {"code": "TENOFF", "minimum": 5000, "percent": 10}}


def find_coupon(code):
    """Return the coupon a code names, or None when no coupon has that code."""
    return COUPONS.get(code)


def apply_coupon(subtotal, coupon):
    """Return the subtotal after the coupon's percent off, or unchanged with no coupon or under its minimum."""
    if coupon is None or subtotal < coupon["minimum"]:
        return subtotal
    return subtotal - subtotal * coupon["percent"] // 100
