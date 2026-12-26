from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import Cart, CartItem, Dish, OrderConfirmation, Restaurant, User
from backend.app.services.eta import calculate_eta_minutes
from backend.app.services.guardrails import (
    check_allergen_safety,
    check_diet_compatibility,
    sanitize_untrusted_text,
)
from backend.app.services.pricing import calculate_order_pricing
from backend.app.services.restaurants import get_user_location


class CartRuleError(ValueError):
    """Raised when a cart operation violates safety, restaurant, or state rules."""


def get_or_create_cart(db: Session, user: User) -> Cart:
    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if not cart:
        cart = Cart(user_id=user.id, version=1)
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def invalidate_active_confirmations(db: Session, cart_id: str) -> int:
    """Invalidate all ACTIVE confirmation IDs tied to this cart whenever the cart changes."""
    now = datetime.now(timezone.utc)
    updated = (
        db.query(OrderConfirmation)
        .filter(OrderConfirmation.cart_id == cart_id, OrderConfirmation.status == "ACTIVE")
        .update({"status": "INVALIDATED"}, synchronize_session=False)
    )
    # Also mark expired ones for hygiene
    db.query(OrderConfirmation).filter(
        OrderConfirmation.cart_id == cart_id,
        OrderConfirmation.status == "ACTIVE",
        OrderConfirmation.expires_at < now,
    ).update({"status": "EXPIRED"}, synchronize_session=False)
    return updated


def validate_dish_for_user(user: User, dish: Dish, restaurant: Restaurant) -> None:
    if not restaurant.is_open:
        raise CartRuleError(
            f"Restaurant '{sanitize_untrusted_text(restaurant.name)[0]}' ({restaurant.id}) "
            f"is currently closed ({sanitize_untrusted_text(restaurant.open_hours)[0]}) and cannot accept orders."
        )

    user_diet = user.profile.diet if user.profile else "nonveg"
    diet_ok, diet_reason = check_diet_compatibility(dish.veg_type, dish.jain_friendly, user_diet)
    if not diet_ok:
        raise CartRuleError(f"Dietary restriction blocked '{sanitize_untrusted_text(dish.name)[0]}': {diet_reason}")

    user_allergens = user.profile.allergens if user.profile else []
    allergen_ok, _conflicts, allergen_reason = check_allergen_safety(dish.allergens, user_allergens)
    if not allergen_ok:
        raise CartRuleError(f"Allergen restriction blocked '{sanitize_untrusted_text(dish.name)[0]}': {allergen_reason}")


def serialize_cart(db: Session, user: User, cart: Optional[Cart] = None) -> dict:
    if cart is None:
        cart = get_or_create_cart(db, user)

    settings = get_settings()
    items = (
        db.query(CartItem, Dish)
        .join(Dish, CartItem.dish_id == Dish.id)
        .filter(CartItem.cart_id == cart.id)
        .order_by(CartItem.created_at.asc())
        .all()
    )

    user_lat, user_lng, _city, formatted_address = get_user_location(db, user)
    budget = user.profile.default_budget if user.profile else None
    user_diet = user.profile.diet if user.profile else "nonveg"
    user_allergens = user.profile.allergens if user.profile else []

    if not items:
        return {
            "cart_id": cart.id,
            "restaurant_id": None,
            "restaurant_name": None,
            "restaurant_is_open": None,
            "version": cart.version,
            "items": [],
            "item_count": 0,
            "subtotal": 0.0,
            "tax": 0.0,
            "delivery_fee": 0.0,
            "packaging_fee": 0.0,
            "platform_fee": 0.0,
            "total": 0.0,
            "distance_km": None,
            "eta_minutes": None,
            "delivery_address": formatted_address,
            "budget": budget,
            "within_budget": True,
            "requires_high_value_confirmation": False,
        }

    restaurant = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
    max_prep = max(d.prep_minutes for _ci, d in items)
    if restaurant:
        distance_km, eta_minutes = calculate_eta_minutes(max_prep, restaurant.lat, restaurant.lng, user_lat, user_lng)
    else:
        distance_km, eta_minutes = 0.0, max_prep

    serialized_items: List[dict] = []
    subtotal = 0.0
    total_qty = 0
    for ci, d in items:
        line_total = round(d.price * ci.quantity, 2)
        subtotal += line_total
        total_qty += ci.quantity
        diet_compatible, _diet_reason = check_diet_compatibility(
            d.veg_type,
            d.jain_friendly,
            user_diet,
        )
        allergen_safe, _allergen_conflicts, _allergen_reason = check_allergen_safety(
            d.allergens,
            user_allergens,
        )
        serialized_items.append(
            {
                "dish_id": d.id,
                "dish_name": sanitize_untrusted_text(d.name)[0],
                "untrusted_content_sanitized": sanitize_untrusted_text(d.name)[1],
                "restaurant_id": d.restaurant_id,
                "veg_type": d.veg_type,
                "jain_friendly": d.jain_friendly,
                "spice_level": d.spice_level,
                "allergens": d.allergens,
                "prep_minutes": d.prep_minutes,
                "quantity": ci.quantity,
                "unit_price": d.price,
                "line_total": line_total,
                "diet_compatible": diet_compatible,
                "allergen_safe": allergen_safe,
            }
        )

    pricing = calculate_order_pricing(subtotal, distance_km)
    within_budget = True if budget is None else pricing["total"] <= budget

    return {
        "cart_id": cart.id,
        "restaurant_id": restaurant.id if restaurant else cart.restaurant_id,
        "restaurant_name": sanitize_untrusted_text(restaurant.name)[0] if restaurant else None,
        "restaurant_is_open": restaurant.is_open if restaurant else None,
        "version": cart.version,
        "items": serialized_items,
        "item_count": total_qty,
        "subtotal": pricing["subtotal"],
        "tax": pricing["tax"],
        "delivery_fee": pricing["delivery_fee"],
        "packaging_fee": pricing["packaging_fee"],
        "platform_fee": pricing["platform_fee"],
        "total": pricing["total"],
        "distance_km": distance_km,
        "eta_minutes": eta_minutes,
        "delivery_address": formatted_address,
        "budget": budget,
        "within_budget": within_budget,
        "requires_high_value_confirmation": pricing["total"] > settings.high_value_threshold_inr,
    }


def add_to_cart_service(
    db: Session,
    user: User,
    dish_id: str,
    quantity: int = 1,
    replace_existing_restaurant: bool = False,
    max_budget: Optional[float] = None,
) -> dict:
    if quantity < 1 or quantity > 50:
        raise CartRuleError("Quantity must be between 1 and 50.")

    dish = db.query(Dish).filter(Dish.id == dish_id.strip().upper()).first()
    if not dish:
        raise CartRuleError(f"Dish '{dish_id}' not found.")

    restaurant = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first()
    if not restaurant:
        raise CartRuleError(f"Restaurant '{dish.restaurant_id}' not found.")

    # Enforce closed restaurant, diet, and allergen rules in backend code
    validate_dish_for_user(user, dish, restaurant)

    cart = get_or_create_cart(db, user)
    existing_items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()

    if existing_items and cart.restaurant_id and cart.restaurant_id != restaurant.id:
        if not replace_existing_restaurant:
            current_rest = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
            current_name = sanitize_untrusted_text(current_rest.name)[0] if current_rest else cart.restaurant_id
            raise CartRuleError(
                f"Your cart already contains items from '{current_name}' ({cart.restaurant_id}). "
                "Clear your cart or set replace_existing_restaurant=true to switch restaurants."
            )
        db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
        cart.restaurant_id = restaurant.id

    if not cart.restaurant_id:
        cart.restaurant_id = restaurant.id

    item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == dish.id)
        .first()
    )
    if item:
        new_qty = item.quantity + quantity
        if new_qty > 50:
            raise CartRuleError("Maximum quantity per dish is 50.")
        item.quantity = new_qty
        item.unit_price = dish.price
    else:
        item = CartItem(cart_id=cart.id, dish_id=dish.id, quantity=quantity, unit_price=dish.price)
        db.add(item)

    cart.version = (cart.version or 0) + 1
    invalidate_active_confirmations(db, cart.id)
    db.flush()
    cart_snapshot = serialize_cart(db, user, cart)
    if max_budget is not None and cart_snapshot["total"] > max_budget:
        db.rollback()
        raise CartRuleError(
            f"Adding this item would bring the full cart total to ₹{cart_snapshot['total']:.2f}, "
            f"over your stated ₹{max_budget:.2f} budget. No cart changes were made."
        )
    db.commit()
    db.refresh(cart)
    return serialize_cart(db, user, cart)


def update_cart_item_service(db: Session, user: User, dish_id: str, quantity: int) -> dict:
    cart = get_or_create_cart(db, user)
    clean_dish_id = dish_id.strip().upper()
    item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == clean_dish_id)
        .first()
    )
    if not item:
        raise CartRuleError(f"Dish '{dish_id}' is not in your cart.")

    if quantity <= 0:
        db.delete(item)
    elif quantity > 50:
        raise CartRuleError("Maximum quantity per dish is 50.")
    else:
        dish = db.query(Dish).filter(Dish.id == clean_dish_id).first()
        rest = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first() if dish else None
        if dish and rest:
            validate_dish_for_user(user, dish, rest)
            item.unit_price = dish.price
        item.quantity = quantity

    db.flush()
    remaining = db.query(CartItem).filter(CartItem.cart_id == cart.id).count()
    if remaining == 0:
        cart.restaurant_id = None

    cart.version = (cart.version or 0) + 1
    invalidate_active_confirmations(db, cart.id)
    db.commit()
    db.refresh(cart)
    return serialize_cart(db, user, cart)


def replace_cart_item_service(
    db: Session,
    user: User,
    old_dish_id: str,
    new_dish_id: str,
    quantity: Optional[int] = None,
    max_budget: Optional[float] = None,
) -> dict:
    """Atomically replace one cart dish after validating the replacement for this user."""
    cart = get_or_create_cart(db, user)
    old_id = old_dish_id.strip().upper()
    new_id = new_dish_id.strip().upper()
    if old_id == new_id:
        raise CartRuleError("Choose a different dish to replace the current item.")

    old_item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == old_id)
        .first()
    )
    if not old_item:
        raise CartRuleError(f"Dish '{old_dish_id}' is not in your cart.")

    new_dish = db.query(Dish).filter(Dish.id == new_id).first()
    if not new_dish:
        raise CartRuleError(f"Replacement dish '{new_dish_id}' not found.")
    new_restaurant = db.query(Restaurant).filter(Restaurant.id == new_dish.restaurant_id).first()
    if not new_restaurant:
        raise CartRuleError(f"Restaurant '{new_dish.restaurant_id}' not found.")
    validate_dish_for_user(user, new_dish, new_restaurant)

    other_items = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id != old_id)
        .all()
    )
    if other_items and cart.restaurant_id != new_restaurant.id:
        raise CartRuleError("The replacement must come from the restaurant already represented in your cart.")

    replacement_quantity = old_item.quantity if quantity is None else quantity
    if replacement_quantity < 1 or replacement_quantity > 50:
        raise CartRuleError("Replacement quantity must be between 1 and 50.")

    new_item = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id, CartItem.dish_id == new_id)
        .first()
    )
    if new_item and new_item.quantity + replacement_quantity > 50:
        raise CartRuleError("Maximum quantity per dish is 50.")

    db.delete(old_item)
    if new_item:
        new_item.quantity += replacement_quantity
        new_item.unit_price = new_dish.price
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                dish_id=new_dish.id,
                quantity=replacement_quantity,
                unit_price=new_dish.price,
            )
        )
    cart.restaurant_id = new_restaurant.id
    cart.version = (cart.version or 0) + 1
    invalidate_active_confirmations(db, cart.id)
    db.flush()
    cart_snapshot = serialize_cart(db, user, cart)
    if max_budget is not None and cart_snapshot["total"] > max_budget:
        db.rollback()
        raise CartRuleError(
            f"The replacement would bring the full cart total to ₹{cart_snapshot['total']:.2f}, "
            f"over your stated ₹{max_budget:.2f} budget. No cart changes were made."
        )
    db.commit()
    db.refresh(cart)
    return serialize_cart(db, user, cart)


def remove_cart_item_service(db: Session, user: User, dish_id: str) -> dict:
    return update_cart_item_service(db, user, dish_id, quantity=0)


def clear_cart_service(db: Session, user: User) -> dict:
    cart = get_or_create_cart(db, user)
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.restaurant_id = None
    cart.version = (cart.version or 0) + 1
    invalidate_active_confirmations(db, cart.id)
    db.commit()
    db.refresh(cart)
    return serialize_cart(db, user, cart)
