MAX_PERCENT_OFF = 50


def apply_coupon(subtotal, coupon):
    if subtotal < coupon["minimum"]:
        return subtotal
    percent = min(coupon["percent"], MAX_PERCENT_OFF)
    return subtotal * (100 - percent) / 100
