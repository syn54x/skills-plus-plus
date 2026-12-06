from shop.coupon import apply_coupon


def cart_total(items, coupon, promo=None):
    subtotal = 0
    for item in items:
        subtotal += item["price"] * item["qty"]
    total = apply_coupon(subtotal, coupon)
    if promo is not None:
        total = total * (100 - promo["percent"]) / 100
    return total
