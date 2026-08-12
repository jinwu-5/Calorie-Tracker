"""USDA FoodData Central client.

Proxied through the backend so the API key never reaches the browser, and so a
rate-limited FDC degrades to manual entry instead of breaking the form.
"""

import logging
from typing import Any

import httpx

from app.config import FDC_API_KEY, FDC_BASE_URL, FDC_TIMEOUT_SECONDS, MAX_FOOD_NAME_LENGTH
from app.schemas import FoodSearchResponse, FoodSuggestion

logger = logging.getLogger(__name__)

ENERGY_NUTRIENT_NUMBERS = {"208", "957", "958"}

# FDC sorts by text relevance, which puts branded products first: "banana"
# returns branded chips at ~330 kcal ahead of "Bananas, raw" at 89. Prefer the
# generic datasets so autofill uses the sensible number.
DATA_TYPE_RANK = {"Foundation": 0, "SR Legacy": 1, "Survey (FNDDS)": 2, "Branded": 3}

# Fetch more than we return so the re-ranking has generic entries to promote.
FETCH_SIZE = 50

UNAVAILABLE_MESSAGE = (
    "Food database is unavailable right now. Please enter the name and calories manually."
)


def extract_calories(food: dict[str, Any]) -> int | None:
    """kcal per 100 g/ml, or None if FDC publishes no energy value.

    Only reads foodNutrients, which is always per 100 g. Branded items also
    carry labelNutrients, but that is per serving, and mixing the two would put
    62 kcal/100 ml next to 150 kcal/serving with no way to tell them apart.
    """
    for nutrient in food.get("foodNutrients") or []:
        number = str(nutrient.get("nutrientNumber") or nutrient.get("number") or "")
        unit = str(nutrient.get("unitName") or "").upper()
        name = str(nutrient.get("nutrientName") or nutrient.get("name") or "").lower()

        if (number in ENERGY_NUTRIENT_NUMBERS or name.startswith("energy")) and unit == "KCAL":
            value = nutrient.get("value", nutrient.get("amount"))
            if isinstance(value, int | float) and value > 0:
                return round(value)
    return None


def to_suggestion(food: dict[str, Any]) -> FoodSuggestion | None:
    description = (food.get("description") or "").strip()
    if not description:
        return None

    # Branded descriptions come back in caps.
    name = description.title() if description.isupper() else description

    serving = None
    size, unit = food.get("servingSize"), food.get("servingSizeUnit")
    if size and unit:
        serving = f"{size:g} {unit}"

    return FoodSuggestion(
        name=name[:MAX_FOOD_NAME_LENGTH],
        calories=extract_calories(food),
        brand=food.get("brandOwner") or food.get("brandName") or None,
        serving_description=serving,
        data_type=food.get("dataType"),
    )


def search_foods(query: str, limit: int = 10) -> FoodSearchResponse:
    """Search FDC. Never raises: upstream failures return source='unavailable'."""
    normalized = query.strip()
    if not normalized:
        return FoodSearchResponse(results=[], source="fdc")

    try:
        response = httpx.post(
            f"{FDC_BASE_URL.rstrip('/')}/foods/search",
            params={"api_key": FDC_API_KEY},
            json={
                "query": normalized,
                "pageSize": FETCH_SIZE,
                "dataType": ["Foundation", "SR Legacy", "Survey (FNDDS)", "Branded"],
            },
            timeout=FDC_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        data = response.json()
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        if code == 429:
            # Expected with DEMO_KEY. Say so, because waiting actually helps.
            logger.warning("FDC rate limited (HTTP 429)")
            return FoodSearchResponse(
                results=[],
                source="unavailable",
                message="Food database request limit reached. Please enter the details manually.",
            )
        if code == 403:
            # A bad FDC_API_KEY, which only an operator can fix, so the user
            # gets the generic message and the detail goes to the log.
            logger.error("FDC rejected the API key (HTTP 403). Check FDC_API_KEY.")
            return FoodSearchResponse(
                results=[], source="unavailable", message=UNAVAILABLE_MESSAGE
            )
        logger.warning("FDC returned HTTP %s", code)
        return FoodSearchResponse(results=[], source="unavailable", message=UNAVAILABLE_MESSAGE)
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("FDC request failed: %s", exc)
        return FoodSearchResponse(results=[], source="unavailable", message=UNAVAILABLE_MESSAGE)

    suggestions = [s for f in data.get("foods") or [] if (s := to_suggestion(f)) is not None]

    def rank(item: FoodSuggestion) -> tuple[bool, int]:
        dataset = DATA_TYPE_RANK.get(item.data_type or "", len(DATA_TYPE_RANK))
        return item.calories is None, dataset

    # Stable sort, so FDC's relevance order survives within each dataset.
    suggestions.sort(key=rank)

    # Branded data repeats the same product from many suppliers.
    seen: set[tuple[str, int | None]] = set()
    results: list[FoodSuggestion] = []
    for suggestion in suggestions:
        key = (suggestion.name.lower(), suggestion.calories)
        if key not in seen:
            seen.add(key)
            results.append(suggestion)
        if len(results) >= limit:
            break

    return FoodSearchResponse(results=results, source="fdc")
