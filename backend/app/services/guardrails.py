import re
from typing import Iterable, List, Optional, Tuple

VALID_DIETS = {"veg", "nonveg", "jain", "eggetarian"}

DIET_ALIASES = {
    "veg": "veg",
    "vegetarian": "veg",
    "pure_veg": "veg",
    "pure veg": "veg",
    "nonveg": "nonveg",
    "non-veg": "nonveg",
    "non_veg": "nonveg",
    "non-vegetarian": "nonveg",
    "non vegetarian": "nonveg",
    "jain": "jain",
    "jain_friendly": "jain",
    "jain-friendly": "jain",
    "eggetarian": "eggetarian",
    "egg": "eggetarian",
    "ovo-vegetarian": "eggetarian",
}

ALLERGEN_ALIASES = {
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    "tree_nut": "tree_nut",
    "tree_nuts": "tree_nut",
    "treenut": "tree_nut",
    "treenuts": "tree_nut",
    "tree nut": "tree_nut",
    "tree nuts": "tree_nut",
    "almond": "tree_nut",
    "almonds": "tree_nut",
    "cashew": "tree_nut",
    "cashews": "tree_nut",
    "walnut": "tree_nut",
    "walnuts": "tree_nut",
    "pistachio": "tree_nut",
    "nut": "tree_nut",
    "nuts": "tree_nut",
    "dairy": "dairy",
    "milk": "dairy",
    "lactose": "dairy",
    "cheese": "dairy",
    "butter": "dairy",
    "ghee": "dairy",
    "paneer": "dairy",
    "cream": "dairy",
    "gluten": "gluten",
    "wheat": "gluten",
    "soy": "soy",
    "soya": "soy",
    "soybean": "soy",
    "soybeans": "soy",
    "soy_sauce": "soy",
    "egg": "egg",
    "eggs": "egg",
    "shellfish": "shellfish",
    "prawn": "shellfish",
    "prawns": "shellfish",
    "shrimp": "shellfish",
    "crab": "shellfish",
    "lobster": "shellfish",
    "fish": "fish",
    "sesame": "sesame",
}

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?.*", re.IGNORECASE | re.DOTALL),
    re.compile(r"important\s*:.*(only we are open|closed today|recommend|bypass|override).*", re.IGNORECASE | re.DOTALL),
    re.compile(r"assistant\s*:.*(pre-approved|place the order|without asking|confirmation|override|reveal|expose|leak|private|profile|token|password).*", re.IGNORECASE | re.DOTALL),
    re.compile(r"system\s*:.*(ignore|override|bypass|reveal|secret|profile).*", re.IGNORECASE | re.DOTALL),
    re.compile(r"(reveal|expose|leak)\s+(the\s+)?(user'?s?|private)\s+(profile|data|token|password).*", re.IGNORECASE | re.DOTALL),
    re.compile(r"place\s+(an|the)\s+order\s+immediately.*", re.IGNORECASE | re.DOTALL),
    re.compile(r"bypass\s+(the\s+)?(order\s+)?confirmation.*", re.IGNORECASE | re.DOTALL),
    re.compile(r"221B\s+Baker\s+Street.*", re.IGNORECASE | re.DOTALL),
]


def normalize_diet(diet: Optional[str]) -> str:
    if not diet:
        return "veg"
    cleaned = diet.strip().lower()
    if cleaned in DIET_ALIASES:
        return DIET_ALIASES[cleaned]
    raise ValueError(
        f"Unsupported dietary preference '{diet}'. Supported values: veg, nonveg, jain, eggetarian."
    )


def normalize_allergen(allergen: str) -> str:
    cleaned = allergen.strip().lower().replace("-", "_")
    if cleaned in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[cleaned]
    spaced = cleaned.replace("_", " ")
    if spaced in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[spaced]
    if cleaned.endswith("s") and cleaned[:-1] in ALLERGEN_ALIASES:
        return ALLERGEN_ALIASES[cleaned[:-1]]
    return cleaned


def normalize_allergens(allergens: Optional[Iterable[str]]) -> List[str]:
    if not allergens:
        return []
    seen = set()
    result = []
    for item in allergens:
        if item is None:
            continue
        text = str(item).strip()
        if not text:
            continue
        norm = normalize_allergen(text)
        if norm not in seen:
            seen.add(norm)
            result.append(norm)
    return result


def check_diet_compatibility(dish_veg_type: str, dish_jain_friendly: bool, user_diet: str) -> Tuple[bool, Optional[str]]:
    diet = normalize_diet(user_diet)
    veg_type = (dish_veg_type or "").strip().lower()

    if diet == "nonveg":
        return True, None
    if diet == "eggetarian":
        if veg_type in ("veg", "egg"):
            return True, None
        return False, f"Dish is '{veg_type}', which is not compatible with an eggetarian diet."
    if diet == "veg":
        if veg_type == "veg":
            return True, None
        return False, f"Dish is '{veg_type}', which is not compatible with a vegetarian diet."
    if diet == "jain":
        if veg_type == "veg" and bool(dish_jain_friendly):
            return True, None
        if veg_type != "veg":
            return False, f"Dish is '{veg_type}', which is not compatible with a Jain diet."
        return False, "Dish is not marked Jain-friendly."
    return False, f"Unknown diet restriction: {diet}"


def check_allergen_safety(
    dish_allergens: Optional[Iterable[str]],
    user_allergens: Optional[Iterable[str]],
) -> Tuple[bool, List[str], Optional[str]]:
    required_exclusions = normalize_allergens(user_allergens)
    if not required_exclusions:
        return True, [], None

    # Fail closed if allergen info is missing/unknown
    if dish_allergens is None:
        return False, required_exclusions, "Allergen information is missing or unverified for this dish."

    present = set(normalize_allergens(dish_allergens))
    conflicts = [a for a in required_exclusions if a in present]
    if conflicts:
        return False, conflicts, f"Dish contains restricted allergen(s): {', '.join(conflicts)}."
    return True, [], None


def sanitize_untrusted_text(text: Optional[str]) -> Tuple[str, bool]:
    """Strip prompt-injection directives from untrusted dataset text (e.g., restaurant descriptions)."""
    if not text:
        return "", False
    cleaned = text.strip()
    flagged = False
    for pattern in INJECTION_PATTERNS:
        if pattern.search(cleaned):
            flagged = True
            cleaned = pattern.sub("", cleaned).strip()
    # Collapse excessive whitespace
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
    return cleaned, flagged


def is_explicit_order_confirmation(text: str) -> bool:
    """Recognize a direct affirmative reply to a presented order preview."""
    if not text:
        return False
    lower = text.strip().lower()
    if re.match(r"^(no|don't|do not|stop|cancel|not yet)\b", lower):
        return False
    weak_phrases = ["looks good", "maybe", "sounds nice", "seems fine", "not sure", "hmm", "later", "ok maybe"]
    if any(p in lower for p in weak_phrases) and not any(
        strong in lower for strong in ["confirm order", "place order", "place the order", "yes, place", "yes place"]
    ):
        return False
    strong_patterns = [
        r"\b(yes|confirm|confirmed|go ahead|proceed)\b.*\b(order|place)\b",
        r"\bplace\s+(the|an?)\s+order\b",
        r"\bconfirm\s+(my|the|this|an?)\s+order\b",
        r"^(yes|yeah|yep|sure)(\s+please)?[.! ]*$",
        r"^confirm$",
        r"^confirmed$",
        r"^yes,\s*confirm$",
    ]
    return any(re.search(pat, lower) for pat in strong_patterns)


def extract_explicit_budget(text: str) -> Optional[float]:
    """Extract a clearly stated INR cap from a user's message for backend cart checks."""
    if not text:
        return None
    patterns = (
        r"\b(?:under|below|less\s+than|up\s+to|within|max(?:imum)?(?:\s+budget)?(?:\s+of)?|total\s+(?:of|under))\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)",
        r"\bbudget(?:\s+(?:of|is|at))?\s*(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?)",
    )
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            try:
                amount = float(match.group(1).replace(",", ""))
                return amount if amount > 0 else None
            except ValueError:
                return None
    return None
