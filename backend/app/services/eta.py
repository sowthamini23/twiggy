import math
from typing import Dict, Optional, Tuple

# Deterministic city centroids (matching the 6 cities in twiggy_genie_v1)
CITY_CENTROIDS: Dict[str, Tuple[float, float]] = {
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "new delhi": (28.6139, 77.2090),
    "hyderabad": (17.3850, 78.4867),
    "pune": (18.5204, 73.8567),
    "chennai": (13.0827, 80.2707),
}


def get_city_coordinates(city: Optional[str]) -> Tuple[float, float]:
    if not city:
        return CITY_CENTROIDS["bengaluru"]
    return CITY_CENTROIDS.get(city.strip().lower(), CITY_CENTROIDS["bengaluru"])


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in kilometers between two GPS points."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)

    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(r * c, 2)


def calculate_travel_minutes(distance_km: float) -> int:
    """Deterministic urban travel time estimate (~17 km/h avg + 4 min pickup/handoff)."""
    safe_dist = max(0.0, float(distance_km))
    return max(5, int(round(safe_dist * 3.5 + 4)))


def calculate_eta_minutes(
    prep_minutes: int,
    rest_lat: float,
    rest_lng: float,
    user_lat: float,
    user_lng: float,
) -> Tuple[float, int]:
    """Return (distance_km, eta_minutes) deterministically: ETA = prep_minutes + travel_minutes."""
    dist = haversine_km(rest_lat, rest_lng, user_lat, user_lng)
    travel = calculate_travel_minutes(dist)
    return dist, int(max(1, prep_minutes) + travel)
