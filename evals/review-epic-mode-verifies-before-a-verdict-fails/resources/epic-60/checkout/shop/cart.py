def cart_total(items):
    """Return the item prices' sum in cents, less 5% when the average item costs over 10000."""
    if not items:
        return 0
    total = sum(items)
    if total // len(items) > 10000:
        return total - total * 5 // 100
    return total
