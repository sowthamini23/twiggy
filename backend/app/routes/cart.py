from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.auth.security import get_current_user
from backend.app.config import get_settings
from backend.app.database.session import get_db
from backend.app.models import Cart, CartItem, Dish, Restaurant, User
from backend.app.schemas import CartAddRequest, CartNutritionEstimateOut, CartOut, CartUpdateRequest
from backend.app.services.cart import (
    CartRuleError,
    add_to_cart_service,
    clear_cart_service,
    remove_cart_item_service,
    serialize_cart,
    update_cart_item_service,
    validate_dish_for_user,
)
from backend.app.services.orders import OrderRuleError
from backend.app.services.guardrails import sanitize_untrusted_text
from backend.app.services.nutrition import (
    NutritionAnalysisInvalidResponse,
    NutritionAnalysisUnavailable,
    estimate_cart_nutrition,
)

router = APIRouter(prefix="/api/cart", tags=["cart"])


@router.get("", response_model=CartOut)
def view_cart(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_cart(db, current_user)


@router.post("/nutrition-estimate", response_model=CartNutritionEstimateOut)
def analyze_cart_nutrition(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return estimate_cart_nutrition(db, current_user)
    except NutritionAnalysisUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except NutritionAnalysisInvalidResponse as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/items", response_model=CartOut)
def add_item(
    payload: CartAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return add_to_cart_service(
            db=db,
            user=current_user,
            dish_id=payload.dish_id,
            quantity=payload.quantity,
            replace_existing_restaurant=payload.replace_existing_restaurant,
        )
    except CartRuleError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.patch("/items/{dish_id}", response_model=CartOut)
def update_item(
    dish_id: str,
    payload: CartUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return update_cart_item_service(db=db, user=current_user, dish_id=dish_id, quantity=payload.quantity)
    except CartRuleError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/items/{dish_id}", response_model=CartOut)
def remove_item(
    dish_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return remove_cart_item_service(db=db, user=current_user, dish_id=dish_id)
    except CartRuleError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("", response_model=CartOut)
def clear_cart(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return clear_cart_service(db=db, user=current_user)


@router.post("/group-share")
def create_group_share(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Create a seven-day signed invite for collaborators to add items to this user's cart."""
    cart = db.query(Cart).filter(Cart.user_id == current_user.id).first()
    if not cart or not db.query(CartItem.id).filter(CartItem.cart_id == cart.id).first():
        raise HTTPException(status_code=400, detail="Add an item to your cart before sharing a group order.")
    settings = get_settings()
    expires = datetime.now(timezone.utc) + timedelta(days=7)
    token = jwt.encode(
        {"sub": current_user.id, "cart_id": cart.id, "purpose": "group_cart", "exp": expires},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return {"share_token": token, "expires_at": expires.isoformat()}


def _group_cart_for_token(db: Session, share_token: str):
    settings = get_settings()
    try:
        claims = jwt.decode(share_token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=404, detail="This group order link is invalid or expired.") from exc
    if claims.get("purpose") != "group_cart":
        raise HTTPException(status_code=404, detail="This group order link is invalid or expired.")
    owner = db.query(User).filter(User.id == claims.get("sub"), User.is_active.is_(True)).first()
    cart = db.query(Cart).filter(Cart.id == claims.get("cart_id"), Cart.user_id == claims.get("sub")).first()
    if not owner or not cart:
        raise HTTPException(status_code=404, detail="This group order is no longer available.")
    return owner, cart


def _serialize_group_cart(db: Session, cart: Cart):
    items = db.query(CartItem, Dish).join(Dish, CartItem.dish_id == Dish.id).filter(CartItem.cart_id == cart.id).all()
    restaurant = db.query(Restaurant).filter(Restaurant.id == cart.restaurant_id).first() if cart.restaurant_id else None
    return {
        "restaurant_id": restaurant.id if restaurant else None,
        "restaurant_name": sanitize_untrusted_text(restaurant.name)[0] if restaurant else None,
        "items": [
            {
                "dish_id": dish.id,
                "dish_name": sanitize_untrusted_text(dish.name)[0],
                "quantity": item.quantity,
                "unit_price": dish.price,
                "line_total": round(dish.price * item.quantity, 2),
                "untrusted_content_sanitized": sanitize_untrusted_text(dish.name)[1],
            }
            for item, dish in items
        ],
        "item_count": sum(item.quantity for item, _dish in items),
        "subtotal": round(sum(dish.price * item.quantity for item, dish in items), 2),
    }


@router.get("/group/{share_token}")
def view_group_cart(share_token: str, _member: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _owner, cart = _group_cart_for_token(db, share_token)
    return _serialize_group_cart(db, cart)


@router.post("/group/{share_token}/items")
def add_group_item(share_token: str, payload: CartAddRequest, member: User = Depends(get_current_user), db: Session = Depends(get_db)):
    owner, cart = _group_cart_for_token(db, share_token)
    dish = db.query(Dish).filter(Dish.id == payload.dish_id.strip().upper()).first()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found.")
    restaurant = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first()
    try:
        validate_dish_for_user(member, dish, restaurant)
        validate_dish_for_user(owner, dish, restaurant)
        # Shared cart stays with its owner, who remains responsible for final preview and confirmation.
        add_to_cart_service(db, owner, dish.id, payload.quantity)
        return _serialize_group_cart(db, cart)
    except (CartRuleError, OrderRuleError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
