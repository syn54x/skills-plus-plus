class Price:
    """One unit's price in a tenant's price list."""

    def __init__(self, amount: float):
        self.amount = amount

    def total(self, quantity: int) -> float:
        """Return the price of `quantity` units."""
        return self.amount * quantity
