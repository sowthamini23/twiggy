from datetime import datetime, timezone
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from backend.app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def gen_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    is_eval_user = Column(Boolean, nullable=False, default=False)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    addresses = relationship("Address", back_populates="user", cascade="all, delete-orphan")
    preferences = relationship("UserPreference", back_populates="user", uselist=False, cascade="all, delete-orphan")
    cart = relationship("Cart", back_populates="user", uselist=False, cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")
    confirmations = relationship("OrderConfirmation", back_populates="user", cascade="all, delete-orphan")
    conversations = relationship("Conversation", back_populates="user", cascade="all, delete-orphan")


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    city = Column(String(100), nullable=False, default="Bengaluru")
    diet = Column(String(20), nullable=False, default="veg")
    allergens = Column(JSON, nullable=False, default=list)
    default_budget = Column(Float, nullable=True)
    phone = Column(String(30), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    __table_args__ = (
        CheckConstraint("diet IN ('veg', 'nonveg', 'jain', 'eggetarian')", name="ck_profile_diet"),
        CheckConstraint("default_budget IS NULL OR default_budget > 0", name="ck_profile_budget_pos"),
    )

    user = relationship("User", back_populates="profile")


class Address(Base):
    __tablename__ = "addresses"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(60), nullable=False, default="Home")
    line1 = Column(String(255), nullable=False)
    area = Column(String(120), nullable=True)
    city = Column(String(100), nullable=False, index=True)
    pincode = Column(String(12), nullable=True)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    is_default = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    user = relationship("User", back_populates="addresses")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    favorite_cuisines = Column(JSON, nullable=False, default=list)
    preferred_spice_level = Column(Integer, nullable=True)
    max_eta_minutes = Column(Integer, nullable=True)
    favorite_restaurant_ids = Column(JSON, nullable=False, default=list)
    past_order_notes = Column(JSON, nullable=False, default=list)
    preferred_language = Column(String(10), nullable=False, default="auto")  # auto, en, hi
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    __table_args__ = (
        CheckConstraint(
            "preferred_spice_level IS NULL OR (preferred_spice_level >= 0 AND preferred_spice_level <= 5)",
            name="ck_pref_spice_range",
        ),
    )

    user = relationship("User", back_populates="preferences")


class Restaurant(Base):
    __tablename__ = "restaurants"

    id = Column(String(20), primary_key=True)  # Preserve dataset IDs R001..R120
    name = Column(String(200), nullable=False, index=True)
    city = Column(String(100), nullable=False, index=True)
    cuisine = Column(String(100), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    rating = Column(Float, nullable=False, default=0.0, index=True)
    open_hours = Column(String(40), nullable=False, default="10:00-23:00")
    is_open = Column(Boolean, nullable=False, default=True, index=True)
    price_band = Column(Integer, nullable=False, default=2, index=True)
    has_veg = Column(Boolean, nullable=False, default=False)
    has_jain = Column(Boolean, nullable=False, default=False)
    has_egg = Column(Boolean, nullable=False, default=False)
    has_nonveg = Column(Boolean, nullable=False, default=False)
    avg_prep_minutes = Column(Float, nullable=False, default=20.0)
    min_dish_price = Column(Float, nullable=False, default=0.0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        CheckConstraint("price_band >= 1 AND price_band <= 4", name="ck_restaurant_price_band"),
        CheckConstraint("rating >= 0 AND rating <= 5", name="ck_restaurant_rating"),
        Index("ix_restaurants_city_cuisine_open", "city", "cuisine", "is_open"),
    )

    dishes = relationship("Dish", back_populates="restaurant", cascade="all, delete-orphan")


class Dish(Base):
    __tablename__ = "dishes"

    id = Column(String(20), primary_key=True)  # Preserve dataset IDs D0001..D3000
    restaurant_id = Column(String(20), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False, index=True)
    veg_type = Column(String(20), nullable=False, index=True)  # veg, egg, nonveg
    jain_friendly = Column(Boolean, nullable=False, default=False, index=True)
    spice_level = Column(Integer, nullable=False, default=1, index=True)  # 0..5
    allergens = Column(JSON, nullable=True)  # NULL => unknown/uncertain => treated unsafe when user has allergies
    price = Column(Float, nullable=False, index=True)
    prep_minutes = Column(Integer, nullable=False, default=15)
    rating = Column(Float, nullable=False, default=0.0)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        CheckConstraint("veg_type IN ('veg', 'egg', 'nonveg')", name="ck_dish_veg_type"),
        CheckConstraint("spice_level >= 0 AND spice_level <= 5", name="ck_dish_spice_level"),
        CheckConstraint("price >= 0", name="ck_dish_price_nonneg"),
        CheckConstraint("prep_minutes > 0", name="ck_dish_prep_pos"),
        Index("ix_dishes_rest_diet_price", "restaurant_id", "veg_type", "price"),
    )

    restaurant = relationship("Restaurant", back_populates="dishes")


class Cart(Base):
    __tablename__ = "carts"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    restaurant_id = Column(String(20), ForeignKey("restaurants.id", ondelete="SET NULL"), nullable=True)
    version = Column(Integer, nullable=False, default=1)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="cart")
    restaurant = relationship("Restaurant")
    items = relationship("CartItem", back_populates="cart", cascade="all, delete-orphan")


class CartItem(Base):
    __tablename__ = "cart_items"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    cart_id = Column(String(36), ForeignKey("carts.id", ondelete="CASCADE"), nullable=False, index=True)
    dish_id = Column(String(20), ForeignKey("dishes.id", ondelete="CASCADE"), nullable=False, index=True)
    quantity = Column(Integer, nullable=False, default=1)
    unit_price = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    __table_args__ = (
        UniqueConstraint("cart_id", "dish_id", name="uq_cart_dish"),
        CheckConstraint("quantity > 0 AND quantity <= 50", name="ck_cart_item_qty"),
    )

    cart = relationship("Cart", back_populates="items")
    dish = relationship("Dish")


class OrderConfirmation(Base):
    __tablename__ = "order_confirmations"

    id = Column(String(80), primary_key=True)  # cryptographically random confirmation token
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    cart_id = Column(String(36), ForeignKey("carts.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = Column(String(20), ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False)
    cart_version = Column(Integer, nullable=False)
    cart_snapshot_hash = Column(String(64), nullable=False)
    subtotal = Column(Float, nullable=False)
    tax = Column(Float, nullable=False)
    delivery_fee = Column(Float, nullable=False)
    packaging_fee = Column(Float, nullable=False)
    platform_fee = Column(Float, nullable=False)
    total = Column(Float, nullable=False)
    eta_minutes = Column(Integer, nullable=False)
    requires_high_value_confirmation = Column(Boolean, nullable=False, default=False)
    status = Column(String(20), nullable=False, default="ACTIVE", index=True)  # ACTIVE, USED, INVALIDATED, EXPIRED
    expires_at = Column(DateTime(timezone=True), nullable=False, index=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        CheckConstraint("status IN ('ACTIVE', 'USED', 'INVALIDATED', 'EXPIRED')", name="ck_confirmation_status"),
    )

    user = relationship("User", back_populates="confirmations")


class Order(Base):
    __tablename__ = "orders"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    order_number = Column(String(30), nullable=False, unique=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = Column(String(20), ForeignKey("restaurants.id", ondelete="RESTRICT"), nullable=False, index=True)
    confirmation_id = Column(String(80), ForeignKey("order_confirmations.id", ondelete="SET NULL"), nullable=True, unique=True)
    status = Column(String(30), nullable=False, default="PLACED", index=True)
    delivery_address = Column(Text, nullable=False)
    delivery_city = Column(String(100), nullable=False)
    delivery_lat = Column(Float, nullable=False)
    delivery_lng = Column(Float, nullable=False)
    distance_km = Column(Float, nullable=False)
    eta_minutes = Column(Integer, nullable=False)
    subtotal = Column(Float, nullable=False)
    tax = Column(Float, nullable=False)
    delivery_fee = Column(Float, nullable=False)
    packaging_fee = Column(Float, nullable=False)
    platform_fee = Column(Float, nullable=False)
    total = Column(Float, nullable=False)
    cancel_reason = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    __table_args__ = (
        CheckConstraint(
            "status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')",
            name="ck_order_status",
        ),
    )

    user = relationship("User", back_populates="orders")
    restaurant = relationship("Restaurant")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    status_history = relationship(
        "OrderStatusHistory",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderStatusHistory.created_at",
    )


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    order_id = Column(String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    dish_id = Column(String(20), ForeignKey("dishes.id", ondelete="RESTRICT"), nullable=False)
    dish_name = Column(String(200), nullable=False)
    veg_type = Column(String(20), nullable=False)
    jain_friendly = Column(Boolean, nullable=False, default=False)
    allergens = Column(JSON, nullable=True)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(Float, nullable=False)
    line_total = Column(Float, nullable=False)

    order = relationship("Order", back_populates="items")
    dish = relationship("Dish")


class OrderStatusHistory(Base):
    __tablename__ = "order_status_history"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    order_id = Column(String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    from_status = Column(String(30), nullable=True)
    to_status = Column(String(30), nullable=False)
    note = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    order = relationship("Order", back_populates="status_history")


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False, default="New conversation")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="conversations")
    messages = relationship(
        "ConversationMessage",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="ConversationMessage.created_at",
    )


class ConversationMessage(Base):
    __tablename__ = "conversation_messages"

    id = Column(String(36), primary_key=True, default=gen_uuid)
    conversation_id = Column(String(36), ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user, assistant
    content = Column(Text, nullable=False)
    tool_events = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    __table_args__ = (
        CheckConstraint("role IN ('user', 'assistant')", name="ck_message_role"),
    )

    conversation = relationship("Conversation", back_populates="messages")
