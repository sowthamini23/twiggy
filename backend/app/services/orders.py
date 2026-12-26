import hashlib
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.models import (
    Cart,
    CartItem,
    Dish,
    Order,
    OrderConfirmation,
    OrderItem,
    OrderStatusHistory,
    Restaurant,
    User,
    UserPreference,
)
from backend.app.services.cart import (
    CartRuleError,
    get_or_create_cart,
    invalidate_active_confirmations,
    serialize_cart,
    validate_dish_for_user,
)
from backend.app.services.eta import calculate_eta_minutes
from backend.app.services.guardrails import sanitize_untrusted_text
from backend.app.services.pricing import calculate_order_pricing
from backend.app.services.restaurants import get_user_location

ORDER_LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]
CANCELLABLE_STATES = {"PLACED", "ACCEPTED"}

VALID_TRANSITIONS: Dict[str, List[str]] = {
    "PLACED": ["ACCEPTED", "CANCELLED"],
    "ACCEPTED": ["PREPARING", "CANCELLED"],
    "PREPARING": ["OUT_FOR_DELIVERY"],
    "OUT_FOR_DELIVERY": ["DELIVERED"],
    "DELIVERED": [],
    "CANCELLED": [],
}


class OrderRuleError(ValueError):
    """Raised when an order operation fails validation or security checks."""


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_cart_snapshot_hash(restaurant_id: str, items: List[dict], total: float) -> str:
    canonical = {
        "restaurant_id": restaurant_id,
        "items": sorted(
            [{"dish_id": i["dish_id"], "quantity": i["quantity"], "unit_price": round(float(i["unit_price"]), 2)} for i in items],
            key=lambda x: x["dish_id"],
        ),
        "total": round(float(total), 2),
    }
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _generate_confirmation_id() -> str:
    return f"conf_{secrets.token_urlsafe(24)}"


def _generate_order_number() -> str:
    return f"TWG-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{secrets.token_hex(3).upper()}"


def serialize_order(db: Session, order: Order) -> dict:
    rest = db.query(Restaurant).filter(Restaurant.id == order.restaurant_id).first()
    items = db.query(OrderItem).filter(OrderItem.order_id == order.id).all()
    history = (
        db.query(OrderStatusHistory)
        .filter(OrderStatusHistory.order_id == order.id)
        .order_by(OrderStatusHistory.created_at.asc())
        .all()
    )
    return {
        "id": order.id,
        "order_number": order.order_number,
        "restaurant_id": order.restaurant_id,
        "restaurant_name": sanitize_untrusted_text(rest.name)[0] if rest else order.restaurant_id,
        "status": order.status,
        "can_cancel": order.status in CANCELLABLE_STATES,
        "delivery_address": order.delivery_address,
        "delivery_city": order.delivery_city,
        "distance_km": order.distance_km,
        "eta_minutes": order.eta_minutes,
        "subtotal": order.subtotal,
        "tax": order.tax,
        "delivery_fee": order.delivery_fee,
        "packaging_fee": order.packaging_fee,
        "platform_fee": order.platform_fee,
        "total": order.total,
        "cancel_reason": order.cancel_reason,
        "created_at": order.created_at,
        "updated_at": order.updated_at,
        "items": [
            {
                "dish_id": i.dish_id,
                "dish_name": sanitize_untrusted_text(i.dish_name)[0],
                "veg_type": i.veg_type,
                "jain_friendly": i.jain_friendly,
                "allergens": i.allergens,
                "quantity": i.quantity,
                "unit_price": i.unit_price,
                "line_total": i.line_total,
                "untrusted_content_sanitized": sanitize_untrusted_text(i.dish_name)[1],
            }
            for i in items
        ],
        "status_history": [
            {
                "from_status": h.from_status,
                "to_status": h.to_status,
                "note": h.note,
                "created_at": h.created_at,
            }
            for h in history
        ],
    }


def _validate_cart_items_and_restaurant(db: Session, user: User, cart: Cart):
    cart_rows = (
        db.query(CartItem, Dish)
        .join(Dish, CartItem.dish_id == Dish.id)
        .filter(CartItem.cart_id == cart.id)
        .all()
    )
    if not cart_rows:
        raise OrderRuleError("Your cart is empty. Add at least one dish before previewing or placing an order.")

    restaurant = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first()
    if not restaurant:
        raise OrderRuleError("Restaurant associated with your cart was not found.")

    if not restaurant.is_open:
        raise OrderRuleError(
            f"Restaurant '{sanitize_untrusted_text(restaurant.name)[0]}' is currently closed "
            f"({sanitize_untrusted_text(restaurant.open_hours)[0]}) and cannot accept orders."
        )

    for _ci, dish in cart_rows:
        try:
            validate_dish_for_user(user, dish, restaurant)
        except CartRuleError as exc:
            raise OrderRuleError(str(exc)) from exc

    return restaurant, cart_rows


def preview_order_service(db: Session, user: User, max_budget: Optional[float] = None) -> dict:
    settings = get_settings()
    cart = get_or_create_cart(db, user)
    restaurant, cart_rows = _validate_cart_items_and_restaurant(db, user, cart)

    user_lat, user_lng, user_city, formatted_address = get_user_location(db, user)
    max_prep = max(d.prep_minutes for _ci, d in cart_rows)
    distance_km, eta_minutes = calculate_eta_minutes(max_prep, restaurant.lat, restaurant.lng, user_lat, user_lng)

    cart_data = serialize_cart(db, user, cart)
    pricing = calculate_order_pricing(cart_data["subtotal"], distance_km)

    budget = max_budget if max_budget is not None else (user.profile.default_budget if user.profile else None)
    exceeds_budget = budget is not None and pricing["total"] > budget
    requires_high_value = pricing["total"] > settings.high_value_threshold_inr

    warnings: List[str] = []
    if exceeds_budget:
        warnings.append(
            f"Order total ₹{pricing['total']:.2f} exceeds your budget of ₹{budget:.2f}."
        )
    if requires_high_value:
        warnings.append(
            f"Order total ₹{pricing['total']:.2f} exceeds ₹{settings.high_value_threshold_inr:.0f}. "
            "An additional explicit confirmation (high_value_confirmed=true) is required before placing this order."
        )

    # Invalidate any previously active confirmation for this cart
    invalidate_active_confirmations(db, cart.id)

    snapshot_hash = compute_cart_snapshot_hash(restaurant.id, cart_data["items"], pricing["total"])
    confirmation_id = _generate_confirmation_id()
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.confirmation_ttl_minutes)

    confirmation = OrderConfirmation(
        id=confirmation_id,
        user_id=user.id,
        cart_id=cart.id,
        restaurant_id=restaurant.id,
        cart_version=cart.version,
        cart_snapshot_hash=snapshot_hash,
        subtotal=pricing["subtotal"],
        tax=pricing["tax"],
        delivery_fee=pricing["delivery_fee"],
        packaging_fee=pricing["packaging_fee"],
        platform_fee=pricing["platform_fee"],
        total=pricing["total"],
        eta_minutes=eta_minutes,
        requires_high_value_confirmation=requires_high_value,
        status="ACTIVE",
        expires_at=expires_at,
    )
    db.add(confirmation)
    db.commit()

    return {
        "confirmation_id": confirmation_id,
        "expires_at": expires_at,
        "restaurant_id": restaurant.id,
        "restaurant_name": sanitize_untrusted_text(restaurant.name)[0],
        "items": cart_data["items"],
        "subtotal": pricing["subtotal"],
        "tax": pricing["tax"],
        "delivery_fee": pricing["delivery_fee"],
        "packaging_fee": pricing["packaging_fee"],
        "platform_fee": pricing["platform_fee"],
        "total": pricing["total"],
        "distance_km": distance_km,
        "eta_minutes": eta_minutes,
        "delivery_address": formatted_address,
        "delivery_city": user_city,
        "budget": budget,
        "exceeds_budget": exceeds_budget,
        "requires_high_value_confirmation": requires_high_value,
        "high_value_threshold": settings.high_value_threshold_inr,
        "warnings": warnings,
    }


def place_order_service(
    db: Session,
    user: User,
    confirmation_id: str,
    explicit_user_confirmation: bool = False,
    high_value_confirmed: bool = False,
    max_budget: Optional[float] = None,
) -> dict:
    if not confirmation_id or not confirmation_id.strip():
        raise OrderRuleError("A valid backend-generated confirmation_id is required to place an order.")
    settings = get_settings()
    now = datetime.now(timezone.utc)

    # Atomic transaction with row-level lock on PostgreSQL
    conf_query = db.query(OrderConfirmation).filter(OrderConfirmation.id == confirmation_id.strip())
    cart_query = db.query(Cart).filter(Cart.user_id == user.id)
    if db.bind and db.bind.dialect.name != "sqlite":
        conf_query = conf_query.with_for_update()
        cart_query = cart_query.with_for_update()

    confirmation = conf_query.first()
    if not confirmation:
        raise OrderRuleError("Invalid confirmation ID. Call preview_order first to generate a confirmation ID.")

    # Strict user isolation check
    if confirmation.user_id != user.id:
        raise OrderRuleError("Confirmation ID does not belong to the authenticated user.")

    if confirmation.status == "USED":
        raise OrderRuleError("Confirmation ID has already been used (replay rejected). Call preview_order for a new one.")

    if confirmation.status == "INVALIDATED":
        raise OrderRuleError("Confirmation ID was invalidated because your cart changed. Call preview_order again.")

    if confirmation.status == "EXPIRED" or _ensure_utc(confirmation.expires_at) < now:
        confirmation.status = "EXPIRED"
        db.commit()
        raise OrderRuleError("Confirmation ID has expired. Call preview_order to generate a fresh confirmation ID.")

    if not explicit_user_confirmation:
        raise OrderRuleError("Explicit user confirmation is required before placing an order.")

    cart = cart_query.first()
    if not cart or cart.id != confirmation.cart_id:
        raise OrderRuleError("Cart mismatch for this confirmation ID.")

    if cart.version != confirmation.cart_version:
        confirmation.status = "INVALIDATED"
        db.commit()
        raise OrderRuleError("Cart was modified after preview. Call preview_order again.")

    restaurant, cart_rows = _validate_cart_items_and_restaurant(db, user, cart)
    user_lat, user_lng, user_city, formatted_address = get_user_location(db, user)
    max_prep = max(d.prep_minutes for _ci, d in cart_rows)
    distance_km, eta_minutes = calculate_eta_minutes(max_prep, restaurant.lat, restaurant.lng, user_lat, user_lng)

    cart_data = serialize_cart(db, user, cart)
    pricing = calculate_order_pricing(cart_data["subtotal"], distance_km)

    # Verify snapshot integrity
    current_hash = compute_cart_snapshot_hash(restaurant.id, cart_data["items"], pricing["total"])
    if current_hash != confirmation.cart_snapshot_hash:
        confirmation.status = "INVALIDATED"
        db.commit()
        raise OrderRuleError("Cart contents or total changed after preview. Call preview_order again.")

    # Enforce budget protection
    if max_budget is not None and pricing["total"] > max_budget:
        raise OrderRuleError(
            f"Order total ₹{pricing['total']:.2f} exceeds the stated budget of ₹{max_budget:.2f}."
        )

    # Enforce high-value > ₹2,000 additional confirmation
    if pricing["total"] > settings.high_value_threshold_inr and not high_value_confirmed:
        raise OrderRuleError(
            f"Order total ₹{pricing['total']:.2f} exceeds ₹{settings.high_value_threshold_inr:.0f}. "
            "An additional explicit confirmation (high_value_confirmed=true) is required to place this order."
        )

    # Create order & consume confirmation atomically
    order = Order(
        order_number=_generate_order_number(),
        user_id=user.id,
        restaurant_id=restaurant.id,
        confirmation_id=confirmation.id,
        status="PLACED",
        delivery_address=formatted_address,
        delivery_city=user_city,
        delivery_lat=user_lat,
        delivery_lng=user_lng,
        distance_km=distance_km,
        eta_minutes=eta_minutes,
        subtotal=pricing["subtotal"],
        tax=pricing["tax"],
        delivery_fee=pricing["delivery_fee"],
        packaging_fee=pricing["packaging_fee"],
        platform_fee=pricing["platform_fee"],
        total=pricing["total"],
    )
    db.add(order)
    db.flush()

    for ci, dish in cart_rows:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=dish.id,
                dish_name=dish.name,
                veg_type=dish.veg_type,
                jain_friendly=dish.jain_friendly,
                allergens=dish.allergens,
                quantity=ci.quantity,
                unit_price=dish.price,
                line_total=round(dish.price * ci.quantity, 2),
            )
        )

    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=None,
            to_status="PLACED",
            note="Order placed with verified confirmation ID.",
        )
    )

    confirmation.status = "USED"
    confirmation.used_at = now

    # Clear cart
    db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()
    cart.restaurant_id = None
    cart.version = (cart.version or 0) + 1

    # Safely update preference memory (NEVER modifies diet or allergens)
    pref = db.query(UserPreference).filter(UserPreference.user_id == user.id).first()
    if not pref:
        pref = UserPreference(user_id=user.id, favorite_cuisines=[], favorite_restaurant_ids=[], past_order_notes=[])
        db.add(pref)
    cuisines = list(pref.favorite_cuisines or [])
    if restaurant.cuisine not in cuisines:
        cuisines.append(restaurant.cuisine)
        pref.favorite_cuisines = cuisines[-5:]
    fav_rests = list(pref.favorite_restaurant_ids or [])
    if restaurant.id not in fav_rests:
        fav_rests.append(restaurant.id)
        pref.favorite_restaurant_ids = fav_rests[-10:]

    db.commit()
    db.refresh(order)
    return serialize_order(db, order)


def list_orders_service(db: Session, user: User, limit: int = 30) -> List[dict]:
    orders = (
        db.query(Order)
        .filter(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
        .limit(max(1, min(limit, 100)))
        .all()
    )
    return [serialize_order(db, o) for o in orders]


def track_order_service(db: Session, user: User, order_id: str) -> dict:
    clean_id = order_id.strip()
    order = (
        db.query(Order)
        .filter(Order.user_id == user.id, (Order.id == clean_id) | (Order.order_number == clean_id))
        .first()
    )
    if not order:
        raise OrderRuleError(f"Order '{order_id}' not found for the authenticated user.")
    return serialize_order(db, order)


def transition_order_status(db: Session, order: Order, new_status: str, note: Optional[str] = None) -> Order:
    allowed = VALID_TRANSITIONS.get(order.status, [])
    if new_status not in allowed:
        raise OrderRuleError(
            f"Invalid status transition from '{order.status}' to '{new_status}'. Allowed next states: {allowed}"
        )
    old_status = order.status
    order.status = new_status
    order.updated_at = datetime.now(timezone.utc)
    db.add(
        OrderStatusHistory(
            order_id=order.id,
            from_status=old_status,
            to_status=new_status,
            note=note or f"Status updated from {old_status} to {new_status}.",
        )
    )
    db.commit()
    db.refresh(order)
    return order


def cancel_order_service(db: Session, user: User, order_id: str, reason: Optional[str] = None) -> dict:
    clean_id = order_id.strip()
    order = (
        db.query(Order)
        .filter(Order.user_id == user.id, (Order.id == clean_id) | (Order.order_number == clean_id))
        .first()
    )
    if not order:
        raise OrderRuleError(f"Order '{order_id}' not found for the authenticated user.")

    if order.status not in CANCELLABLE_STATES:
        raise OrderRuleError(
            f"Order '{order.order_number}' cannot be cancelled because it is already '{order.status}'. "
            "Cancellation is only permitted in PLACED or ACCEPTED stages."
        )

    order.cancel_reason = (reason or "Cancelled by user")[:255]
    order = transition_order_status(db, order, "CANCELLED", note=order.cancel_reason)
    return serialize_order(db, order)
