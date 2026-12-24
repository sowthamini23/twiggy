import math
from typing import Dict


def calculate_order_pricing(subtotal: float, distance_km: float = 0.0) -> Dict[str, float]:
    """Deterministic pricing breakdown in INR."""
    clean_subtotal = round(max(0.0, float(subtotal)), 2)
    if clean_subtotal == 0.0:
        return {
            "subtotal": 0.0,
            "tax": 0.0,
            "delivery_fee": 0.0,
            "packaging_fee": 0.0,
            "platform_fee": 0.0,
            "total": 0.0,
        }

    # 5% GST on food subtotal
    tax = round(clean_subtotal * 0.05, 2)
    # Deterministic distance-based delivery fee: ₹25 base for <= 2km, +₹5/km beyond, capped at ₹69
    extra_km = max(0, math.ceil(max(0.0, float(distance_km)) - 2.0))
    delivery_fee = float(min(69, 25 + extra_km * 5))
    packaging_fee = 15.0
    platform_fee = 5.0
    total = round(clean_subtotal + tax + delivery_fee + packaging_fee + platform_fee, 2)

    return {
        "subtotal": clean_subtotal,
        "tax": tax,
        "delivery_fee": delivery_fee,
        "packaging_fee": packaging_fee,
        "platform_fee": platform_fee,
        "total": total,
    }
