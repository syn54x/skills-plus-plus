class CouponExpired(Exception):
    """Raised when a coupon is applied after its expiry date."""


def apply_coupon(subtotal, coupon, today):
    """Return the subtotal after the coupon's percent off, or unchanged under its minimum."""
    if today > coupon["expires"]:
        raise CouponExpired(coupon["code"])
    if subtotal < coupon["minimum"]:
        return subtotal
    return subtotal - subtotal * coupon["percent"] // 100
