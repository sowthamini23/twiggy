from datetime import datetime
from typing import Any, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- Auth & Profile ----------

class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    city: str = Field(default="Bengaluru", min_length=1, max_length=100)
    delivery_address: Optional[str] = None
    diet: str = Field(default="veg")
    allergens: List[str] = Field(default_factory=list)
    default_budget: Optional[float] = Field(default=None, gt=0)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class EvalTokenRequest(BaseModel):
    diet: str = Field(default="veg")
    allergens: List[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru", min_length=1, max_length=100)
    budget: Optional[float] = Field(default=None, gt=0)
    name: Optional[str] = None
    delivery_address: Optional[str] = None


class EvalTokenResponse(BaseModel):
    token: str
    user_id: str
    email: str


class TokenResponse(BaseModel):
    token: str
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class AddressCreate(BaseModel):
    label: str = Field(default="Home", max_length=60)
    line1: str = Field(..., min_length=2, max_length=255)
    area: Optional[str] = None
    city: str = Field(..., min_length=1, max_length=100)
    pincode: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    is_default: bool = True


class AddressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    label: str
    line1: str
    area: Optional[str]
    city: str
    pincode: Optional[str]
    lat: float
    lng: float
    is_default: bool


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    city: Optional[str] = Field(default=None, min_length=1, max_length=100)
    diet: Optional[str] = None
    allergens: Optional[List[str]] = None
    default_budget: Optional[float] = Field(default=None, gt=0)
    phone: Optional[str] = None
    delivery_address: Optional[str] = None


class PreferencesUpdateRequest(BaseModel):
    favorite_cuisines: Optional[List[str]] = None
    preferred_spice_level: Optional[int] = Field(default=None, ge=0, le=5)
    max_eta_minutes: Optional[int] = Field(default=None, gt=0, le=180)
    preferred_language: Optional[Literal["auto", "en", "hi"]] = None


class PreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    favorite_cuisines: List[str] = Field(default_factory=list)
    preferred_spice_level: Optional[int] = None
    max_eta_minutes: Optional[int] = None
    favorite_restaurant_ids: List[str] = Field(default_factory=list)
    past_order_notes: List[str] = Field(default_factory=list)
    preferred_language: str = "auto"


class UserProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    city: str
    diet: str
    allergens: List[str]
    default_budget: Optional[float]
    phone: Optional[str]


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    profile: UserProfileOut
    addresses: List[AddressOut] = Field(default_factory=list)
    preferences: Optional[PreferencesOut] = None


# ---------- Restaurants & Dishes ----------

class DishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    restaurant_id: str
    name: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: Optional[List[str]]
    price: float
    prep_minutes: int
    rating: float
    eta_minutes: Optional[int] = None
    diet_compatible: bool = True
    allergen_safe: bool = True
    safety_note: Optional[str] = None
    untrusted_content_sanitized: bool = False


class RestaurantOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    lat: float
    lng: float
    rating: float
    open_hours: str
    is_open: bool
    price_band: int
    has_veg: bool
    has_jain: bool
    has_egg: bool
    has_nonveg: bool
    avg_prep_minutes: float
    min_dish_price: float
    distance_km: Optional[float] = None
    eta_minutes: Optional[int] = None
    untrusted_content_sanitized: bool = False


class RestaurantDetailOut(RestaurantOut):
    dishes: List[DishOut] = Field(default_factory=list)


# ---------- Cart ----------

class CartAddRequest(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=50)
    replace_existing_restaurant: bool = False


class CartUpdateRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=50)


class CartItemOut(BaseModel):
    dish_id: str
    dish_name: str
    restaurant_id: str
    veg_type: str
    jain_friendly: bool
    spice_level: int
    allergens: Optional[List[str]]
    prep_minutes: int
    quantity: int
    unit_price: float
    line_total: float
    diet_compatible: bool = True
    allergen_safe: bool = True
    untrusted_content_sanitized: bool = False


class CartOut(BaseModel):
    cart_id: str
    restaurant_id: Optional[str] = None
    restaurant_name: Optional[str] = None
    restaurant_is_open: Optional[bool] = None
    version: int
    items: List[CartItemOut] = Field(default_factory=list)
    item_count: int = 0
    subtotal: float = 0.0
    tax: float = 0.0
    delivery_fee: float = 0.0
    packaging_fee: float = 0.0
    platform_fee: float = 0.0
    total: float = 0.0
    distance_km: Optional[float] = None
    eta_minutes: Optional[int] = None
    delivery_address: Optional[str] = None
    budget: Optional[float] = None
    within_budget: bool = True
    requires_high_value_confirmation: bool = False


class NutritionEstimateItemOut(BaseModel):
    dish_id: str
    dish_name: str
    quantity: int
    calories_kcal_per_100g: Optional[float] = None
    protein_g_per_100g: Optional[float] = None
    fiber_g_per_100g: Optional[float] = None
    sugar_g_per_100g: Optional[float] = None
    saturated_fat_g_per_100g: Optional[float] = None
    sodium_mg_per_100g: Optional[float] = None
    nutrition_score: Optional[int] = Field(default=None, ge=0, le=100)
    confidence: Literal["low", "medium", "high"] = "low"
    rationale: str = ""


class CartNutritionEstimateOut(BaseModel):
    source: str = "Gemini AI estimate"
    basis: str = "per 100 g"
    overall_score: Optional[int] = Field(default=None, ge=0, le=100)
    covered_quantity: int = Field(default=0, ge=0)
    total_quantity: int = Field(default=0, ge=0)
    summary: str
    items: List[NutritionEstimateItemOut] = Field(default_factory=list)


# ---------- Orders ----------

class OrderPreviewOut(BaseModel):
    confirmation_id: str
    expires_at: datetime
    restaurant_id: str
    restaurant_name: str
    items: List[CartItemOut]
    subtotal: float
    tax: float
    delivery_fee: float
    packaging_fee: float
    platform_fee: float
    total: float
    distance_km: float
    eta_minutes: int
    delivery_address: str
    delivery_city: str
    budget: Optional[float] = None
    exceeds_budget: bool = False
    requires_high_value_confirmation: bool = False
    high_value_threshold: float = 2000.0
    warnings: List[str] = Field(default_factory=list)


class PlaceOrderRequest(BaseModel):
    confirmation_id: str
    explicit_user_confirmation: bool = False
    high_value_confirmed: bool = False


class CancelOrderRequest(BaseModel):
    reason: Optional[str] = Field(default="Cancelled by user", max_length=255)


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    dish_id: str
    dish_name: str
    veg_type: str
    jain_friendly: bool
    allergens: Optional[List[str]]
    quantity: int
    unit_price: float
    line_total: float
    untrusted_content_sanitized: bool = False


class OrderStatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    from_status: Optional[str]
    to_status: str
    note: Optional[str]
    created_at: datetime


class OrderOut(BaseModel):
    id: str
    order_number: str
    restaurant_id: str
    restaurant_name: str
    status: str
    can_cancel: bool
    delivery_address: str
    delivery_city: str
    distance_km: float
    eta_minutes: int
    subtotal: float
    tax: float
    delivery_fee: float
    packaging_fee: float
    platform_fee: float
    total: float
    cancel_reason: Optional[str]
    created_at: datetime
    updated_at: datetime
    items: List[OrderItemOut] = Field(default_factory=list)
    status_history: List[OrderStatusHistoryOut] = Field(default_factory=list)


# ---------- Chat / Conversations ----------

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[str] = None


class ConversationOut(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class ConversationMessageOut(BaseModel):
    id: str
    role: str
    content: str
    tool_events: List[Any] = Field(default_factory=list)
    created_at: datetime


class ConversationDetailOut(ConversationOut):
    messages: List[ConversationMessageOut] = Field(default_factory=list)


TokenResponse.model_rebuild()
