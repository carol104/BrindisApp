from decimal import Decimal, ROUND_HALF_UP


def discounted_price(price: Decimal | float, discount_percentage: int) -> Decimal:
    original = Decimal(str(price))
    discount_factor = Decimal(100 - discount_percentage) / Decimal(100)
    return (original * discount_factor).quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )
