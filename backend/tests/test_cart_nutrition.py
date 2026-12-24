import json

from backend.app.services import nutrition
from backend.tests.conftest import create_eval_headers


def _add_test_dish(client, headers):
    response = client.post(
        "/api/cart/items",
        headers=headers,
        json={"dish_id": "D0001", "quantity": 2},
    )
    assert response.status_code == 200, response.text


def test_cors_allows_current_vercel_alias_and_preview(client):
    origins = [
        "https://twiggy-manasasowthamini54-5181s-projects.vercel.app",
        "https://twiggy-eavvwpj71-manasasowthamini54-5181s-projects.vercel.app",
    ]
    for origin in origins:
        response = client.options(
            "/api/cart/nutrition-estimate",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == origin


def test_cart_nutrition_estimate_uses_minimal_cart_data(client, monkeypatch):
    headers, _user_data = create_eval_headers(client, diet="veg", allergens=["peanuts"])
    _add_test_dish(client, headers)
    submitted_payload = {}

    def fake_generate(_model, cart_payload):
        submitted_payload.update(json.loads(cart_payload))
        return json.dumps(
            {
                "items": [
                    {
                        "dish_id": "D0001",
                        "calories_kcal_per_100g": 180,
                        "protein_g_per_100g": 8.5,
                        "fiber_g_per_100g": 2.5,
                        "sugar_g_per_100g": 3,
                        "saturated_fat_g_per_100g": 1.2,
                        "sodium_mg_per_100g": 320,
                        "nutrition_score": 78,
                        "confidence": "medium",
                        "rationale": "Typical preparation estimate.",
                    }
                ],
                "summary": "Typical recipe estimate.",
            }
        )

    monkeypatch.setattr(nutrition, "_generate_nutrition_json", fake_generate)
    response = client.post("/api/cart/nutrition-estimate", headers=headers)

    assert response.status_code == 200, response.text
    result = response.json()
    assert result["overall_score"] == 78
    assert result["covered_quantity"] == result["total_quantity"] == 2
    assert result["items"][0]["calories_kcal_per_100g"] == 180
    assert result["items"][0]["confidence"] == "medium"

    assert set(submitted_payload) == {"items"}
    assert set(submitted_payload["items"][0]) == {
        "dish_id",
        "dish_name",
        "quantity",
        "cuisine",
        "veg_type",
    }
    assert submitted_payload["items"][0]["quantity"] == 2


def test_cart_nutrition_estimate_rejects_unknown_dish_ids(client, monkeypatch):
    headers, _user_data = create_eval_headers(client, diet="veg")
    _add_test_dish(client, headers)
    monkeypatch.setattr(
        nutrition,
        "_generate_nutrition_json",
        lambda _model, _payload: json.dumps(
            {
                "items": [
                    {
                        "dish_id": "NOT_IN_CART",
                        "nutrition_score": 70,
                        "confidence": "low",
                        "rationale": "Unmatched.",
                    }
                ],
                "summary": "Estimate.",
            }
        ),
    )

    response = client.post("/api/cart/nutrition-estimate", headers=headers)

    assert response.status_code == 502
    assert "could not match every cart item" in response.json()["detail"].lower()
