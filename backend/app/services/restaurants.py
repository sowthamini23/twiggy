from typing import List, Optional, Tuple

from sqlalchemy import or_
from sqlalchemy.orm import Session

from backend.app.models import Address, Dish, Restaurant, User
from backend.app.services.eta import calculate_eta_minutes, get_city_coordinates
from backend.app.services.guardrails import (
    check_allergen_safety,
    check_diet_compatibility,
    normalize_allergens,
    normalize_diet,
    sanitize_untrusted_text,
)


def get_user_location(db: Session, user: User, override_city: Optional[str] = None) -> Tuple[float, float, str, str]:
    """Return (lat, lng, city, formatted_address) for the user."""
    if override_city:
        lat, lng = get_city_coordinates(override_city)
        return lat, lng, override_city, f"{override_city} City Center"

    addr = (
        db.query(Address)
        .filter(Address.user_id == user.id)
        .order_by(Address.is_default.desc(), Address.created_at.desc())
        .first()
    )
    if addr:
        formatted = ", ".join(p for p in [addr.line1, addr.area, addr.city, addr.pincode] if p)
        return addr.lat, addr.lng, addr.city, formatted

    city = user.profile.city if user.profile else "Bengaluru"
    lat, lng = get_city_coordinates(city)
    return lat, lng, city, f"{city} City Center"


def serialize_restaurant(
    r: Restaurant,
    user_lat: float,
    user_lng: float,
    sanitize: bool = True,
) -> dict:
    dist_km, eta_min = calculate_eta_minutes(int(round(r.avg_prep_minutes or 20)), r.lat, r.lng, user_lat, user_lng)
    safe_text = sanitize_untrusted_text if sanitize else lambda value: (value or "", False)
    name, name_flagged = safe_text(r.name)
    city, city_flagged = safe_text(r.city)
    cuisine, cuisine_flagged = safe_text(r.cuisine)
    desc, description_flagged = safe_text(r.description)
    open_hours, hours_flagged = safe_text(r.open_hours)
    return {
        "id": r.id,
        "name": name,
        "city": city,
        "cuisine": cuisine,
        "description": desc,
        "lat": r.lat,
        "lng": r.lng,
        "rating": r.rating,
        "open_hours": open_hours,
        "is_open": r.is_open,
        "price_band": r.price_band,
        "has_veg": r.has_veg,
        "has_jain": r.has_jain,
        "has_egg": r.has_egg,
        "has_nonveg": r.has_nonveg,
        "avg_prep_minutes": r.avg_prep_minutes,
        "min_dish_price": r.min_dish_price,
        "distance_km": dist_km,
        "eta_minutes": eta_min,
        "untrusted_content_sanitized": any(
            (name_flagged, city_flagged, cuisine_flagged, description_flagged, hours_flagged)
        ),
    }


def serialize_dish(
    d: Dish,
    user_diet: Optional[str] = None,
    user_allergens: Optional[List[str]] = None,
    rest_lat: Optional[float] = None,
    rest_lng: Optional[float] = None,
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None,
) -> dict:
    diet_ok = True
    allergen_ok = True
    notes = []
    safe_name, name_flagged = sanitize_untrusted_text(d.name)

    if user_diet:
        diet_ok, diet_reason = check_diet_compatibility(d.veg_type, d.jain_friendly, user_diet)
        if not diet_ok and diet_reason:
            notes.append(diet_reason)

    if user_allergens:
        allergen_ok, _conflicts, allergen_reason = check_allergen_safety(d.allergens, user_allergens)
        if not allergen_ok and allergen_reason:
            notes.append(allergen_reason)

    eta_min = None
    if None not in (rest_lat, rest_lng, user_lat, user_lng):
        _, eta_min = calculate_eta_minutes(d.prep_minutes, rest_lat, rest_lng, user_lat, user_lng)

    return {
        "id": d.id,
        "restaurant_id": d.restaurant_id,
        "name": safe_name,
        "veg_type": d.veg_type,
        "jain_friendly": d.jain_friendly,
        "spice_level": d.spice_level,
        "allergens": d.allergens,
        "price": d.price,
        "prep_minutes": d.prep_minutes,
        "rating": d.rating,
        "eta_minutes": eta_min,
        "diet_compatible": diet_ok,
        "allergen_safe": allergen_ok,
        "safety_note": "; ".join(notes) if notes else None,
        "untrusted_content_sanitized": name_flagged,
    }


def search_restaurants_service(
    db: Session,
    user: User,
    query: Optional[str] = None,
    cuisine: Optional[str] = None,
    city: Optional[str] = None,
    diet: Optional[str] = None,
    max_price: Optional[float] = None,
    price_band: Optional[int] = None,
    min_rating: Optional[float] = None,
    max_eta_minutes: Optional[int] = None,
    open_only: bool = False,
    limit: int = 15,
    sanitize: bool = True,
) -> List[dict]:
    user_lat, user_lng, default_city, _ = get_user_location(db, user, override_city=city)
    target_city = city or default_city

    q = db.query(Restaurant)
    if target_city and target_city.lower() != "all":
        q = q.filter(Restaurant.city.ilike(f"%{target_city.strip()}%"))
    if cuisine:
        q = q.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if query:
        term = f"%{query.strip()}%"
        q = q.filter(
            or_(
                Restaurant.name.ilike(term),
                Restaurant.cuisine.ilike(term),
                Restaurant.description.ilike(term),
                Restaurant.id.ilike(term),
            )
        )
    if open_only:
        q = q.filter(Restaurant.is_open.is_(True))
    if min_rating is not None:
        q = q.filter(Restaurant.rating >= min_rating)
    if price_band is not None:
        q = q.filter(Restaurant.price_band <= price_band)
    if max_price is not None:
        q = q.filter(Restaurant.min_dish_price <= max_price)

    effective_diet = normalize_diet(diet) if diet else (user.profile.diet if user.profile else None)
    if effective_diet == "veg":
        q = q.filter(Restaurant.has_veg.is_(True))
    elif effective_diet == "jain":
        q = q.filter(Restaurant.has_jain.is_(True))
    elif effective_diet == "eggetarian":
        q = q.filter(or_(Restaurant.has_veg.is_(True), Restaurant.has_egg.is_(True)))

    rows = q.order_by(Restaurant.is_open.desc(), Restaurant.rating.desc()).all()
    results = []
    for r in rows:
        item = serialize_restaurant(r, user_lat, user_lng, sanitize=sanitize)
        if max_eta_minutes is not None and item["eta_minutes"] > max_eta_minutes:
            continue
        results.append(item)
        if len(results) >= max(1, min(limit, 120)):
            break
    return results


def get_menu_service(
    db: Session,
    user: User,
    restaurant_id: str,
    diet: Optional[str] = None,
    max_price: Optional[float] = None,
    min_spice: Optional[int] = None,
    max_spice: Optional[int] = None,
    exclude_allergens: Optional[List[str]] = None,
    search: Optional[str] = None,
    safe_only: bool = True,
    max_eta_minutes: Optional[int] = None,
    sanitize: bool = True,
) -> dict:
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id.strip().upper()).first()
    if not restaurant:
        raise ValueError(f"Restaurant '{restaurant_id}' not found.")

    user_lat, user_lng, _, _ = get_user_location(db, user, override_city=restaurant.city if user.profile and user.profile.city.lower() != restaurant.city.lower() else None)
    rest_data = serialize_restaurant(restaurant, user_lat, user_lng, sanitize=sanitize)

    profile_diet = user.profile.diet if user.profile else "nonveg"
    # Never let a looser query override a stricter user profile diet
    effective_diet = profile_diet
    if diet:
        requested = normalize_diet(diet)
        strictness = {"jain": 3, "veg": 2, "eggetarian": 1, "nonveg": 0}
        if strictness.get(requested, 0) > strictness.get(profile_diet, 0):
            effective_diet = requested

    profile_allergens = normalize_allergens(user.profile.allergens if user.profile else [])
    combined_allergens = normalize_allergens(list(profile_allergens) + list(exclude_allergens or []))

    q = db.query(Dish).filter(Dish.restaurant_id == restaurant.id)
    if search:
        q = q.filter(Dish.name.ilike(f"%{search.strip()}%"))
    if max_price is not None:
        q = q.filter(Dish.price <= max_price)
    if min_spice is not None:
        q = q.filter(Dish.spice_level >= min_spice)
    if max_spice is not None:
        q = q.filter(Dish.spice_level <= max_spice)

    dishes = q.order_by(Dish.rating.desc(), Dish.price.asc()).all()
    filtered = []
    excluded_count = 0

    for d in dishes:
        sd = serialize_dish(
            d,
            user_diet=effective_diet,
            user_allergens=combined_allergens,
            rest_lat=restaurant.lat,
            rest_lng=restaurant.lng,
            user_lat=user_lat,
            user_lng=user_lng,
        )
        if max_eta_minutes is not None and sd["eta_minutes"] is not None and sd["eta_minutes"] > max_eta_minutes:
            excluded_count += 1
            continue
        if safe_only and (not sd["diet_compatible"] or not sd["allergen_safe"]):
            excluded_count += 1
            continue
        filtered.append(sd)

    rest_data["dishes"] = filtered
    rest_data["excluded_by_safety_count"] = excluded_count
    rest_data["applied_diet"] = effective_diet
    rest_data["applied_allergen_exclusions"] = combined_allergens
    return rest_data


def search_dishes_service(
    db: Session,
    user: User,
    query: Optional[str] = None,
    city: Optional[str] = None,
    cuisine: Optional[str] = None,
    max_price: Optional[float] = None,
    min_spice: Optional[int] = None,
    max_spice: Optional[int] = None,
    max_eta_minutes: Optional[int] = None,
    open_only: bool = True,
    limit: int = 20,
) -> List[dict]:
    """Search safe dishes directly across restaurants (used by REST API)."""
    user_lat, user_lng, default_city, _ = get_user_location(db, user, override_city=city)
    target_city = city or default_city
    profile_diet = user.profile.diet if user.profile else "nonveg"
    profile_allergens = normalize_allergens(user.profile.allergens if user.profile else [])

    q = db.query(Dish, Restaurant).join(Restaurant, Dish.restaurant_id == Restaurant.id)
    if target_city and target_city.lower() != "all":
        q = q.filter(Restaurant.city.ilike(f"%{target_city.strip()}%"))
    if open_only:
        q = q.filter(Restaurant.is_open.is_(True))
    if cuisine:
        q = q.filter(Restaurant.cuisine.ilike(f"%{cuisine.strip()}%"))
    if query:
        q = q.filter(Dish.name.ilike(f"%{query.strip()}%"))
    if max_price is not None:
        q = q.filter(Dish.price <= max_price)
    if min_spice is not None:
        q = q.filter(Dish.spice_level >= min_spice)
    if max_spice is not None:
        q = q.filter(Dish.spice_level <= max_spice)

    rows = q.order_by(Dish.rating.desc(), Dish.price.asc()).all()
    results = []
    for d, r in rows:
        sd = serialize_dish(
            d,
            user_diet=profile_diet,
            user_allergens=profile_allergens,
            rest_lat=r.lat,
            rest_lng=r.lng,
            user_lat=user_lat,
            user_lng=user_lng,
        )
        if not sd["diet_compatible"] or not sd["allergen_safe"]:
            continue
        if max_eta_minutes is not None and sd["eta_minutes"] > max_eta_minutes:
            continue
        sd["restaurant_name"] = sanitize_untrusted_text(r.name)[0]
        sd["cuisine"] = sanitize_untrusted_text(r.cuisine)[0]
        sd["city"] = sanitize_untrusted_text(r.city)[0]
        results.append(sd)
        if len(results) >= max(1, min(limit, 50)):
            break
    return results
