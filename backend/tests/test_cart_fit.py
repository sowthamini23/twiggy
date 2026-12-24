from backend.app.models import CartItem, Dish, User
from backend.app.services.cart import get_or_create_cart, serialize_cart
from backend.tests.conftest import create_eval_headers


def test_cart_profile_fit_flags_mark_diet_and_allergen_conflicts(client, db_session):
    _headers, user_data = create_eval_headers(
        client,
        diet="veg",
        allergens=["peanuts"],
    )
    user = db_session.query(User).filter(User.id == user_data["user_id"]).first()
    cart = get_or_create_cart(db_session, user)
    dish = db_session.query(Dish).filter(Dish.veg_type != "veg").first()
    assert dish is not None

    dish.allergens = ["peanuts"]
    cart.restaurant_id = dish.restaurant_id
    db_session.add(
        CartItem(
            cart_id=cart.id,
            dish_id=dish.id,
            quantity=1,
            unit_price=dish.price,
        )
    )
    db_session.flush()

    serialized_cart = serialize_cart(db_session, user, cart)

    assert serialized_cart["items"][0]["diet_compatible"] is False
    assert serialized_cart["items"][0]["allergen_safe"] is False
    db_session.rollback()
