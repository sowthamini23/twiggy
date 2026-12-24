import csv
import json
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from backend.app.config import get_settings
from backend.app.database.session import get_session_factory, init_db
from backend.app.models import Dish, Restaurant
from backend.app.services.guardrails import normalize_allergens


def _safe_float(val, default: float = 0.0) -> float:
    try:
        return float(val) if val is not None and val != "" else default
    except (ValueError, TypeError):
        return default


def _safe_int(val, default: int = 0) -> int:
    try:
        return int(round(float(val))) if val is not None and val != "" else default
    except (ValueError, TypeError):
        return default


def _safe_bool(val, default: bool = False) -> bool:
    if isinstance(val, bool):
        return val
    if val is None or val == "":
        return default
    return str(val).strip().lower() in ("true", "1", "yes", "y")


def _load_dataset_records(dataset_dir: Path) -> Tuple[List[dict], List[dict]]:
    rest_json = dataset_dir / "restaurants.json"
    dish_json = dataset_dir / "dishes.json"
    rest_csv = dataset_dir / "restaurants.csv"
    dish_csv = dataset_dir / "dishes.csv"

    if rest_json.exists() and dish_json.exists():
        with open(rest_json, "r", encoding="utf-8") as f:
            restaurants = json.load(f)
        with open(dish_json, "r", encoding="utf-8") as f:
            dishes = json.load(f)
        return restaurants, dishes

    if rest_csv.exists() and dish_csv.exists():
        with open(rest_csv, "r", encoding="utf-8") as f:
            restaurants = list(csv.DictReader(f))
        with open(dish_csv, "r", encoding="utf-8") as f:
            dishes = []
            for row in csv.DictReader(f):
                raw_allergens = row.get("allergens", "")
                row["allergens"] = [a for a in raw_allergens.split(";") if a.strip()] if raw_allergens else []
                dishes.append(row)
        return restaurants, dishes

    raise FileNotFoundError(f"Dataset files not found in {dataset_dir}")


def seed_database(db: Session, dataset_dir: Optional[str] = None, force: bool = False) -> Dict[str, int]:
    """Idempotently import all restaurants and dishes preserving original IDs."""
    existing_rest = db.query(Restaurant).count()
    existing_dish = db.query(Dish).count()
    if not force and existing_rest >= 120 and existing_dish >= 3000:
        return {"restaurants": existing_rest, "dishes": existing_dish, "skipped": 1}

    path = Path(dataset_dir or get_settings().dataset_dir)
    raw_restaurants, raw_dishes = _load_dataset_records(path)

    # Pre-compute restaurant dietary & price aggregates from dishes
    rest_agg = defaultdict(lambda: {"veg": False, "jain": False, "egg": False, "nonveg": False, "preps": [], "prices": []})
    normalized_dishes = []

    for d in raw_dishes:
        dish_id = str(d.get("id", "")).strip()
        rest_id = str(d.get("restaurant_id", "")).strip()
        if not dish_id or not rest_id:
            continue
        veg_type = str(d.get("veg_type", "veg")).strip().lower()
        if veg_type not in ("veg", "egg", "nonveg"):
            veg_type = "veg"
        jain_friendly = _safe_bool(d.get("jain_friendly"), False) and veg_type == "veg"
        spice_level = max(0, min(5, _safe_int(d.get("spice_level"), 1)))
        raw_allergens = d.get("allergens")
        allergens = None if raw_allergens is None else normalize_allergens(raw_allergens)
        price = max(0.0, _safe_float(d.get("price"), 0.0))
        prep_minutes = max(1, _safe_int(d.get("prep_minutes"), 15))
        rating = max(0.0, min(5.0, _safe_float(d.get("rating"), 0.0)))

        agg = rest_agg[rest_id]
        agg[veg_type] = True
        if jain_friendly:
            agg["jain"] = True
        agg["preps"].append(prep_minutes)
        agg["prices"].append(price)

        normalized_dishes.append(
            {
                "id": dish_id,
                "restaurant_id": rest_id,
                "name": str(d.get("name", "Unnamed Dish")).strip() or "Unnamed Dish",
                "veg_type": veg_type,
                "jain_friendly": jain_friendly,
                "spice_level": spice_level,
                "allergens": allergens,
                "price": price,
                "prep_minutes": prep_minutes,
                "rating": rating,
            }
        )

    existing_rest_map = {r.id: r for r in db.query(Restaurant).all()}
    for r in raw_restaurants:
        rid = str(r.get("id", "")).strip()
        if not rid:
            continue
        agg = rest_agg[rid]
        avg_prep = round(sum(agg["preps"]) / len(agg["preps"]), 1) if agg["preps"] else 20.0
        min_price = min(agg["prices"]) if agg["prices"] else 0.0
        fields = {
            "name": str(r.get("name", "Unnamed Restaurant")).strip() or "Unnamed Restaurant",
            "city": str(r.get("city", "Bengaluru")).strip() or "Bengaluru",
            "cuisine": str(r.get("cuisine", "Multi-Cuisine")).strip() or "Multi-Cuisine",
            "description": str(r.get("description", "") or "").strip(),
            "lat": _safe_float(r.get("lat"), 12.9716),
            "lng": _safe_float(r.get("lng"), 77.5946),
            "rating": max(0.0, min(5.0, _safe_float(r.get("rating"), 0.0))),
            "open_hours": str(r.get("open_hours", "10:00-23:00")).strip() or "10:00-23:00",
            "is_open": _safe_bool(r.get("is_open"), True),
            "price_band": max(1, min(4, _safe_int(r.get("price_band"), 2))),
            "has_veg": agg["veg"],
            "has_jain": agg["jain"],
            "has_egg": agg["egg"],
            "has_nonveg": agg["nonveg"],
            "avg_prep_minutes": avg_prep,
            "min_dish_price": min_price,
        }
        if rid in existing_rest_map:
            obj = existing_rest_map[rid]
            for k, v in fields.items():
                setattr(obj, k, v)
        else:
            db.add(Restaurant(id=rid, **fields))

    db.flush()

    valid_rest_ids = {r.id for r in db.query(Restaurant.id).all()}
    existing_dish_map = {d.id: d for d in db.query(Dish).all()}
    for d in normalized_dishes:
        if d["restaurant_id"] not in valid_rest_ids:
            continue
        did = d["id"]
        if did in existing_dish_map:
            obj = existing_dish_map[did]
            for k, v in d.items():
                if k != "id":
                    setattr(obj, k, v)
        else:
            db.add(Dish(**d))

    db.commit()
    return {
        "restaurants": db.query(Restaurant).count(),
        "dishes": db.query(Dish).count(),
        "skipped": 0,
    }


if __name__ == "__main__":
    init_db()
    SessionFactory = get_session_factory()
    session = SessionFactory()
    try:
        result = seed_database(session, force=True)
        print(f"Seed complete: {result}")
    finally:
        session.close()
