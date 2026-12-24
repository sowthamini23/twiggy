from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.auth.security import get_current_user
from backend.app.database.session import get_db
from backend.app.models import Address, User, UserPreference, UserProfile
from backend.app.routes.auth import serialize_user
from backend.app.schemas import (
    AddressCreate,
    AddressOut,
    PreferencesOut,
    PreferencesUpdateRequest,
    ProfileUpdateRequest,
    UserOut,
)
from backend.app.services.eta import get_city_coordinates
from backend.app.services.guardrails import normalize_allergens, normalize_diet

router = APIRouter(tags=["profile"])


@router.get("/api/profile", response_model=UserOut)
def get_profile(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.put("/api/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)

    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.city is not None:
        profile.city = payload.city.strip()
    if payload.diet is not None:
        try:
            profile.diet = normalize_diet(payload.diet)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.allergens is not None:
        profile.allergens = normalize_allergens(payload.allergens)
    if payload.default_budget is not None:
        profile.default_budget = payload.default_budget
    if payload.phone is not None:
        profile.phone = payload.phone.strip()

    if payload.delivery_address is not None and payload.delivery_address.strip():
        city = profile.city
        lat, lng = get_city_coordinates(city)
        default_addr = (
            db.query(Address)
            .filter(Address.user_id == current_user.id, Address.is_default.is_(True))
            .first()
        )
        if default_addr:
            default_addr.line1 = payload.delivery_address.strip()
            default_addr.city = city
            default_addr.lat = lat
            default_addr.lng = lng
        else:
            db.add(
                Address(
                    user_id=current_user.id,
                    label="Home",
                    line1=payload.delivery_address.strip(),
                    city=city,
                    lat=lat,
                    lng=lng,
                    is_default=True,
                )
            )

    db.commit()
    db.refresh(current_user)
    return serialize_user(current_user)


@router.get("/api/addresses", response_model=List[AddressOut])
def list_addresses(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return (
        db.query(Address)
        .filter(Address.user_id == current_user.id)
        .order_by(Address.is_default.desc(), Address.created_at.desc())
        .all()
    )


@router.post("/api/addresses", response_model=AddressOut, status_code=status.HTTP_201_CREATED)
def add_address(
    payload: AddressCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    lat, lng = (payload.lat, payload.lng)
    if lat is None or lng is None:
        lat, lng = get_city_coordinates(payload.city)

    if payload.is_default:
        db.query(Address).filter(Address.user_id == current_user.id).update({"is_default": False})

    addr = Address(
        user_id=current_user.id,
        label=payload.label.strip(),
        line1=payload.line1.strip(),
        area=payload.area.strip() if payload.area else None,
        city=payload.city.strip(),
        pincode=payload.pincode.strip() if payload.pincode else None,
        lat=lat,
        lng=lng,
        is_default=payload.is_default,
    )
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return addr


@router.delete("/api/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_address(
    address_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(Address)
        .filter(Address.id == address_id, Address.user_id == current_user.id)
        .first()
    )
    if not addr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")
    db.delete(addr)
    db.commit()


@router.get("/api/preferences", response_model=PreferencesOut)
def get_preferences(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


@router.put("/api/preferences", response_model=PreferencesOut)
def update_preferences(
    payload: PreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)

    if payload.favorite_cuisines is not None:
        pref.favorite_cuisines = [c.strip() for c in payload.favorite_cuisines if c.strip()]
    if payload.preferred_spice_level is not None:
        pref.preferred_spice_level = payload.preferred_spice_level
    if payload.max_eta_minutes is not None:
        pref.max_eta_minutes = payload.max_eta_minutes
    if payload.preferred_language is not None:
        pref.preferred_language = payload.preferred_language

    db.commit()
    db.refresh(pref)
    return pref
