"""FDC client. Network is mocked with respx, so these never call the real API."""

import httpx
import pytest
import respx

from app.services import fdc
from tests.conftest import auth

URL = "https://api.nal.usda.gov/fdc/v1/foods/search"


def food(description, calories, data_type="Branded", **extra):
    return {
        "description": description,
        "dataType": data_type,
        "foodNutrients": [
            {"nutrientNumber": "208", "unitName": "KCAL", "value": calories},
        ],
        **extra,
    }


# --------------------------------------------------------------------------- #
# Parsing
# --------------------------------------------------------------------------- #
@respx.mock
def test_parses_name_and_calories():
    respx.post(URL).mock(
        return_value=httpx.Response(200, json={"foods": [food("Bananas, raw", 89, "SR Legacy")]})
    )
    result = fdc.search_foods("banana")
    assert result.source == "fdc"
    assert result.results[0].name == "Bananas, raw"
    assert result.results[0].calories == 89


@respx.mock
def test_shouty_branded_names_are_title_cased():
    respx.post(URL).mock(return_value=httpx.Response(200, json={"foods": [food("WHOLE MILK", 62)]}))
    assert fdc.search_foods("milk").results[0].name == "Whole Milk"


@respx.mock
def test_accepts_the_alternate_nutrient_spelling():
    # Some FDC datasets use "number"/"amount" instead of "nutrientNumber"/"value".
    payload = {
        "description": "Odd shape",
        "dataType": "Foundation",
        "foodNutrients": [{"number": "208", "unitName": "KCAL", "amount": 123}],
    }
    respx.post(URL).mock(return_value=httpx.Response(200, json={"foods": [payload]}))
    assert fdc.search_foods("x").results[0].calories == 123


@respx.mock
def test_label_nutrients_are_ignored():
    # labelNutrients is per serving; foodNutrients is per 100 g. Mixing them
    # would put two different bases in the same dropdown.
    payload = food("Milk", 62)
    payload["labelNutrients"] = {"calories": {"value": 150}}
    respx.post(URL).mock(return_value=httpx.Response(200, json={"foods": [payload]}))
    assert fdc.search_foods("milk").results[0].calories == 62


@respx.mock
def test_entry_without_energy_still_appears_but_with_no_calories():
    payload = {"description": "Mystery", "dataType": "Branded", "foodNutrients": []}
    respx.post(URL).mock(return_value=httpx.Response(200, json={"foods": [payload]}))
    result = fdc.search_foods("x")
    assert result.results[0].calories is None


@respx.mock
def test_entries_without_a_description_are_dropped():
    respx.post(URL).mock(
        return_value=httpx.Response(200, json={"foods": [{"description": "  "}]})
    )
    assert fdc.search_foods("x").results == []


# --------------------------------------------------------------------------- #
# Ranking and dedup
# --------------------------------------------------------------------------- #
@respx.mock
def test_generic_datasets_outrank_branded():
    # This is the bug the ranking exists for: FDC returns branded chips first,
    # so autofilling the top hit would record ~330 kcal for a banana.
    respx.post(URL).mock(
        return_value=httpx.Response(
            200,
            json={
                "foods": [
                    food("Banana Chips", 330, "Branded"),
                    food("Bananas, raw", 89, "SR Legacy"),
                    food("Bananas, overripe", 85, "Foundation"),
                ]
            },
        )
    )
    names = [r.name for r in fdc.search_foods("banana").results]
    assert names[0] == "Bananas, overripe"  # Foundation first
    assert names[1] == "Bananas, raw"  # then SR Legacy
    assert names[2] == "Banana Chips"  # Branded last


@respx.mock
def test_entries_without_calories_sink_to_the_bottom():
    no_energy = {"description": "No energy", "dataType": "Foundation", "foodNutrients": []}
    respx.post(URL).mock(
        return_value=httpx.Response(200, json={"foods": [no_energy, food("Has energy", 50)]})
    )
    names = [r.name for r in fdc.search_foods("x").results]
    assert names == ["Has energy", "No energy"]


@respx.mock
def test_identical_name_and_calories_are_deduplicated():
    respx.post(URL).mock(
        return_value=httpx.Response(
            200, json={"foods": [food("Whole Milk", 62) for _ in range(5)]}
        )
    )
    assert len(fdc.search_foods("milk").results) == 1


@respx.mock
def test_same_name_different_calories_are_kept():
    respx.post(URL).mock(
        return_value=httpx.Response(
            200, json={"foods": [food("Whole Milk", 62), food("Whole Milk", 67)]}
        )
    )
    assert len(fdc.search_foods("milk").results) == 2


@respx.mock
def test_limit_is_respected():
    respx.post(URL).mock(
        return_value=httpx.Response(
            200, json={"foods": [food(f"Food {i}", 100 + i) for i in range(20)]}
        )
    )
    assert len(fdc.search_foods("x", limit=3).results) == 3


# --------------------------------------------------------------------------- #
# Failure handling
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(429),
        httpx.Response(403),
        httpx.Response(500),
        httpx.Response(200, text="<html>not json"),
    ],
)
@respx.mock
def test_upstream_failures_degrade_instead_of_raising(response):
    respx.post(URL).mock(return_value=response)
    result = fdc.search_foods("banana")
    assert result.source == "unavailable"
    assert result.results == []
    assert result.message


@pytest.mark.parametrize(
    "error", [httpx.ConnectError("refused"), httpx.ReadTimeout("slow")]
)
@respx.mock
def test_network_errors_degrade(error):
    respx.post(URL).mock(side_effect=error)
    result = fdc.search_foods("banana")
    assert result.source == "unavailable"


@respx.mock
def test_rate_limit_and_bad_key_give_different_messages():
    # 429 means wait; 403 means fix the key. Same message would send an
    # operator looking in the wrong place.
    respx.post(URL).mock(return_value=httpx.Response(429))
    rate_limited = fdc.search_foods("a").message

    respx.post(URL).mock(return_value=httpx.Response(403))
    bad_key = fdc.search_foods("b").message

    assert "limit" in rate_limited.lower()
    assert rate_limited != bad_key


def test_blank_query_does_not_call_the_api():
    # No respx mock registered: a real call would error.
    assert fdc.search_foods("   ").results == []


# --------------------------------------------------------------------------- #
# Endpoint
# --------------------------------------------------------------------------- #
def test_search_requires_a_token(client):
    assert client.get("/api/foods/search?q=banana").status_code == 401


def test_query_shorter_than_two_characters_is_422(client, alice):
    assert client.get("/api/foods/search?q=b", headers=auth(alice)).status_code == 422


def test_limit_bounds_are_enforced(client, alice):
    assert client.get("/api/foods/search?q=banana&limit=0", headers=auth(alice)).status_code == 422
    assert (
        client.get("/api/foods/search?q=banana&limit=1000", headers=auth(alice)).status_code == 422
    )


@respx.mock
def test_endpoint_returns_200_even_when_fdc_is_down(client, alice):
    respx.post(URL).mock(return_value=httpx.Response(429))
    response = client.get("/api/foods/search?q=banana", headers=auth(alice))
    assert response.status_code == 200
    assert response.json()["source"] == "unavailable"
