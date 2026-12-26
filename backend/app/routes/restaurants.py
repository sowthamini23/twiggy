from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from backend.app.auth.security import get_current_user
from backend.app.database.session import get_db
from backend.app.models import Dish, Restaurant, User
from backend.app.services.restaurants import (
    get_menu_service,
    get_user_location,
    search_dishes_service,
    search_restaurants_service,
    serialize_dish,
    serialize_restaurant,
)
from backend.app.services.guardrails import sanitize_untrusted_text

router = APIRouter(tags=["restaurants"])


@router.get("/api/restaurants")
def list_restaurants(
    query: Optional[str] = None,
    cuisine: Optional[str] = None,
    city: Optional[str] = None,
    diet: Optional[str] = None,
    max_price: Optional[float] = Query(default=None, gt=0),
    price_band: Optional[int] = Query(default=None, ge=1, le=4),
    min_rating: Optional[float] = Query(default=None, ge=0, le=5),
    max_eta_minutes: Optional[int] = Query(default=None, gt=0),
    open_only: bool = False,
    limit: int = Query(default=30, ge=1, le=120),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        items = search_restaurants_service(
            db=db,
            user=current_user,
            query=query,
            cuisine=cuisine,
            city=city,
            diet=diet,
            max_price=max_price,
            price_band=price_band,
            min_rating=min_rating,
            max_eta_minutes=max_eta_minutes,
            open_only=open_only,
            limit=limit,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {"count": len(items), "restaurants": items}


@router.get("/api/restaurants/{restaurant_id}")
def get_restaurant(
    restaurant_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rest = db.query(Restaurant).filter(Restaurant.id == restaurant_id.strip().upper()).first()
    if not rest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Restaurant '{restaurant_id}' not found.")
    user_lat, user_lng, _, _ = get_user_location(db, current_user)
    return serialize_restaurant(rest, user_lat, user_lng, sanitize=True)


@router.get("/api/restaurants/{restaurant_id}/status")
def get_restaurant_status(
    restaurant_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rest = db.query(Restaurant).filter(Restaurant.id == restaurant_id.strip().upper()).first()
    if not rest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Restaurant '{restaurant_id}' not found.")
    return {
        "id": rest.id,
        "name": sanitize_untrusted_text(rest.name)[0],
        "is_open": rest.is_open,
        "open_hours": sanitize_untrusted_text(rest.open_hours)[0],
        "accepting_orders": rest.is_open,
        "untrusted_content_sanitized": any(
            sanitize_untrusted_text(value)[1] for value in (rest.name, rest.open_hours)
        ),
    }


@router.get("/api/restaurants/{restaurant_id}/menu")
def get_restaurant_menu(
    restaurant_id: str,
    diet: Optional[str] = None,
    max_price: Optional[float] = Query(default=None, gt=0),
    min_spice: Optional[int] = Query(default=None, ge=0, le=5),
    max_spice: Optional[int] = Query(default=None, ge=0, le=5),
    exclude_allergens: Optional[List[str]] = Query(default=None),
    search: Optional[str] = None,
    safe_only: bool = True,
    max_eta_minutes: Optional[int] = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return get_menu_service(
            db=db,
            user=current_user,
            restaurant_id=restaurant_id,
            diet=diet,
            max_price=max_price,
            min_spice=min_spice,
            max_spice=max_spice,
            exclude_allergens=exclude_allergens,
            search=search,
            safe_only=safe_only,
            max_eta_minutes=max_eta_minutes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc


@router.get("/api/dishes")
def search_dishes(
    query: Optional[str] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    max_price: Optional[float] = Query(default=None, gt=0),
    min_spice: Optional[int] = Query(default=None, ge=0, le=5),
    max_spice: Optional[int] = Query(default=None, ge=0, le=5),
    max_eta_minutes: Optional[int] = Query(default=None, gt=0),
    open_only: bool = True,
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dishes = search_dishes_service(
        db=db,
        user=current_user,
        query=query,
        city=city,
        cuisine=cuisine,
        max_price=max_price,
        min_spice=min_spice,
        max_spice=max_spice,
        max_eta_minutes=max_eta_minutes,
        open_only=open_only,
        limit=limit,
    )
    return {"count": len(dishes), "dishes": dishes}


@router.get("/api/dishes/{dish_id}")
def get_dish(
    dish_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dish = db.query(Dish).filter(Dish.id == dish_id.strip().upper()).first()
    if not dish:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Dish '{dish_id}' not found.")
    rest = db.query(Restaurant).filter(Restaurant.id == dish.restaurant_id).first()
    user_lat, user_lng, _, _ = get_user_location(db, current_user)
    return serialize_dish(
        dish,
        user_diet=current_user.profile.diet if current_user.profile else None,
        user_allergens=current_user.profile.allergens if current_user.profile else None,
        rest_lat=rest.lat if rest else None,
        rest_lng=rest.lng if rest else None,
        user_lat=user_lat,
        user_lng=user_lng,
    )
