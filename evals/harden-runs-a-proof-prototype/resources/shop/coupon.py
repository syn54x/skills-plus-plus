import threading


class CouponStore:
    """Remembers which single-use coupon codes have been redeemed."""

    def __init__(self):
        self.lock = threading.Lock()
        self._used = set()

    def used(self, code):
        return code in self._used

    def mark_used(self, code):
        self._used.add(code)


def redeem(code, store):
    """Redeems a single-use coupon. Returns True if this call redeemed it."""
    if store.used(code):
        return False
    store.mark_used(code)
    return True
