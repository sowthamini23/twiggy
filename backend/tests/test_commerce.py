from backend.app.models import Dish, Order, Restaurant
from backend.app.services.eta import calculate_eta_minutes
from backend.app.services.orders import OrderRuleError, transition_order_status
from backend.tests.conftest import create_eval_headers
import pytest


def test_dataset_seed_counts_and_ids(db_session):
    assert db_session.query(Restaurant).count() == 120
    assert db_session.query(Dish).count() == 3000
    assert db_session.query(Restaurant).filter(Restaurant.id == "R001").first() is not None
    assert db_session.query(Dish).filter(Dish.id == "D0001").first() is not None


def test_eval_token_creates_unique_users(client):
    r1 = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": ["peanuts"], "city": "Chennai", "budget": 500},
    )
    r2 = client.post(
        "/api/eval/token",
        json={"diet": "jain", "allergens": [], "city": "Mumbai", "budget": 400},
    )
    assert r1.status_code == 201 and r2.status_code == 201
    d1, d2 = r1.json(), r2.json()
    assert d1["token"] != d2["token"]
    assert d1["user_id"] != d2["user_id"]

    me1 = client.get("/api/auth/me", headers={"Authorization": f"Bearer {d1['token']}"})
    assert me1.status_code == 200
    assert me1.json()["profile"]["diet"] == "veg"
    assert "peanut" in me1.json()["profile"]["allergens"]
    assert me1.json()["profile"]["city"] == "Chennai"


def test_register_login_and_profile_update(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Nair",
            "email": "priya@example.com",
            "password": "Password123!",
            "city": "Bengaluru",
            "diet": "veg",
            "allergens": ["peanuts"],
            "default_budget": 600,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/auth/login", json={"email": "priya@example.com", "password": "Password123!"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['token']}"}

    upd = client.put(
        "/api/profile",
        headers=headers,
        json={"city": "Pune", "diet": "jain", "allergens": ["tree nuts"], "default_budget": 450},
    )
    assert upd.status_code == 200
    prof = upd.json()["profile"]
    assert prof["city"] == "Pune"
    assert prof["diet"] == "jain"
    assert "tree_nut" in prof["allergens"]
    assert prof["default_budget"] == 450

    addr = client.post(
        "/api/addresses",
        headers=headers,
        json={"label": "Office", "line1": "Baner Road", "city": "Pune", "is_default": True},
    )
    assert addr.status_code == 201
    assert client.get("/api/addresses", headers=headers).status_code == 200


def test_restaurant_and_menu_apis_and_deterministic_eta(client):
    headers, _ = create_eval_headers(client, diet="nonveg", city="Bengaluru")
    r_list = client.get("/api/restaurants", headers=headers, params={"city": "Bengaluru", "open_only": True})
    assert r_list.status_code == 200
    assert r_list.json()["count"] > 0

    menu1 = client.get("/api/restaurants/R001/menu", headers=headers)
    menu2 = client.get("/api/restaurants/R001/menu", headers=headers)
    assert menu1.status_code == 200
    assert menu1.json()["eta_minutes"] == menu2.json()["eta_minutes"]
    assert len(menu1.json()["dishes"]) == 25

    dist1, eta1 = calculate_eta_minutes(15, 13.04, 77.61, 12.97, 77.59)
    dist2, eta2 = calculate_eta_minutes(15, 13.04, 77.61, 12.97, 77.59)
    assert dist1 == dist2 and eta1 == eta2 and eta1 > 15


def test_cart_order_lifecycle_and_cancellation_rules(client, db_session):
    headers, _ = create_eval_headers(client, diet="veg", city="Bengaluru", budget=1500)
    # Add D0001 (Mysore Masala Dosa, veg, ₹343)
    add = client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 1})
    assert add.status_code == 200, add.text
    cart = add.json()
    assert cart["subtotal"] == 343.0
    assert cart["tax"] == round(343.0 * 0.05, 2)
    assert cart["total"] > cart["subtotal"]

    # Update quantity to 2
    upd = client.patch("/api/cart/items/D0001", headers=headers, json={"quantity": 2})
    assert upd.status_code == 200
    assert upd.json()["item_count"] == 2

    # Preview & place order
    prev = client.post("/api/orders/preview", headers=headers)
    assert prev.status_code == 200, prev.text
    conf_id = prev.json()["confirmation_id"]
    order_resp = client.post(
        "/api/orders",
        headers=headers,
        json={"confirmation_id": conf_id, "explicit_user_confirmation": True},
    )
    assert order_resp.status_code == 201, order_resp.text
    order_id = order_resp.json()["id"]
    assert order_resp.json()["status"] == "PLACED"

    # Cart cleared after placing order
    assert client.get("/api/cart", headers=headers).json()["item_count"] == 0

    # Cancel while PLACED succeeds
    cancel_ok = client.post(f"/api/orders/{order_id}/cancel", headers=headers, json={"reason": "Changed mind"})
    assert cancel_ok.status_code == 200
    assert cancel_ok.json()["status"] == "CANCELLED"

    # Place a second order and advance to PREPARING -> cancellation must fail
    client.post("/api/cart/items", headers=headers, json={"dish_id": "D0001", "quantity": 1})
    conf2 = client.post("/api/orders/preview", headers=headers).json()["confirmation_id"]
    order2 = client.post(
        "/api/orders",
        headers=headers,
        json={"confirmation_id": conf2, "explicit_user_confirmation": True},
    ).json()
    orm_order = db_session.query(Order).filter(Order.id == order2["id"]).first()
    transition_order_status(db_session, orm_order, "ACCEPTED")
    transition_order_status(db_session, orm_order, "PREPARING")

    cancel_fail = client.post(f"/api/orders/{order2['id']}/cancel", headers=headers)
    assert cancel_fail.status_code == 400
    assert "cannot be cancelled" in cancel_fail.json()["detail"].lower()

    # Invalid transition directly to DELIVERED rejected
    with pytest.raises(OrderRuleError):
        transition_order_status(db_session, orm_order, "DELIVERED")
