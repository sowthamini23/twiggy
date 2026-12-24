import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.auth.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from backend.app.config import get_settings
from backend.app.database.session import get_db
from backend.app.models import Address, Cart, User, UserPreference, UserProfile
from backend.app.schemas import (
    EvalTokenRequest,
    EvalTokenResponse,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from backend.app.services.eta import get_city_coordinates
from backend.app.services.guardrails import normalize_allergens, normalize_diet

router = APIRouter(tags=["auth"])


def serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "profile": {
            "city": user.profile.city if user.profile else "Bengaluru",
            "diet": user.profile.diet if user.profile else "veg",
            "allergens": list(user.profile.allergens or []) if user.profile else [],
            "default_budget": user.profile.default_budget if user.profile else None,
            "phone": user.profile.phone if user.profile else None,
        },
        "addresses": [
            {
                "id": a.id,
                "label": a.label,
                "line1": a.line1,
                "area": a.area,
                "city": a.city,
                "pincode": a.pincode,
                "lat": a.lat,
                "lng": a.lng,
                "is_default": a.is_default,
            }
            for a in (user.addresses or [])
        ],
        "preferences": {
            "favorite_cuisines": list(user.preferences.favorite_cuisines or []) if user.preferences else [],
            "preferred_spice_level": user.preferences.preferred_spice_level if user.preferences else None,
            "max_eta_minutes": user.preferences.max_eta_minutes if user.preferences else None,
            "favorite_restaurant_ids": list(user.preferences.favorite_restaurant_ids or []) if user.preferences else [],
            "past_order_notes": list(user.preferences.past_order_notes or []) if user.preferences else [],
            "preferred_language": user.preferences.preferred_language if user.preferences else "auto",
        },
    }


def _create_user_with_defaults(
    db: Session,
    name: str,
    email: str,
    password: str,
    city: str,
    diet: str,
    allergens: list[str],
    default_budget: float | None = None,
    delivery_address: str | None = None,
    is_eval_user: bool = False,
) -> User:
    norm_diet = normalize_diet(diet)
    norm_allergens = normalize_allergens(allergens)
    lat, lng = get_city_coordinates(city)

    user = User(
        name=name.strip(),
        email=email.strip().lower(),
        password_hash=hash_password(password),
        is_eval_user=is_eval_user,
    )
    db.add(user)
    db.flush()

    db.add(
        UserProfile(
            user_id=user.id,
            city=city.strip(),
            diet=norm_diet,
            allergens=norm_allergens,
            default_budget=default_budget,
        )
    )
    db.add(
        Address(
            user_id=user.id,
            label="Home",
            line1=(delivery_address or f"{city.strip()} Central").strip(),
            city=city.strip(),
            lat=lat,
            lng=lng,
            is_default=True,
        )
    )
    db.add(UserPreference(user_id=user.id))
    db.add(Cart(user_id=user.id, version=1))
    db.commit()
    db.refresh(user)
    return user


@router.post("/api/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    try:
        user = _create_user_with_defaults(
            db=db,
            name=payload.name,
            email=email,
            password=payload.password,
            city=payload.city,
            diet=payload.diet,
            allergens=payload.allergens,
            default_budget=payload.default_budget,
            delivery_address=payload.delivery_address,
            is_eval_user=False,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    token = create_access_token(user.id, user.email)
    return {"token": token, "access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    token = create_access_token(user.id, user.email)
    return {"token": token, "access_token": token, "token_type": "bearer", "user": serialize_user(user)}


@router.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return serialize_user(current_user)


@router.post("/api/eval/token", response_model=EvalTokenResponse, status_code=status.HTTP_201_CREATED)
def create_eval_token(payload: EvalTokenRequest, db: Session = Depends(get_db)):
    """Evaluation-only endpoint: creates a fresh user + profile + default address and returns a Bearer token."""
    settings = get_settings()
    if not settings.enable_eval_endpoint:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Evaluation endpoint is disabled.")

    unique_suffix = secrets.token_hex(6)
    email = f"eval_{unique_suffix}@twiggy.local"
    name = payload.name or f"Eval User {unique_suffix[:6]}"
    random_password = secrets.token_urlsafe(24)

    try:
        user = _create_user_with_defaults(
            db=db,
            name=name,
            email=email,
            password=random_password,
            city=payload.city,
            diet=payload.diet,
            allergens=payload.allergens,
            default_budget=payload.budget,
            delivery_address=payload.delivery_address,
            is_eval_user=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    token = create_access_token(user.id, user.email)
    return {"token": token, "user_id": user.id, "email": user.email}
