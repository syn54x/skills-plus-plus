def cart_total(items):
    """The cart's total: the sum of each item's price times its quantity, less the average discount."""
    if not items:
        return 0
    subtotal = sum(item["price"] * item["quantity"] for item in items)
    average_discount = sum(item.get("discount", 0) for item in items) / len(items)
    return subtotal - average_discount
