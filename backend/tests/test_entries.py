from datetime import UTC, datetime, timedelta

from tests.conftest import auth

NOW = datetime.now(UTC)


def payload(**overrides):
    body = {
        "name": "Banana",
        "calories": 105,
        "consumed_at": (NOW - timedelta(hours=1)).isoformat(),
    }
    body.update(overrides)
    return body


# --------------------------------------------------------------------------- #
# Creating
# --------------------------------------------------------------------------- #
def test_create_returns_201_and_the_entry(client, alice):
    response = client.post("/api/entries", json=payload(), headers=auth(alice))
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Banana"
    assert body["calories"] == 105
    assert body["user_id"] == alice.id


def test_name_whitespace_is_collapsed(client, alice):
    body = client.post(
        "/api/entries", json=payload(name="  Grilled   cheese "), headers=auth(alice)
    ).json()
    assert body["name"] == "Grilled cheese"


def test_entry_is_owned_by_the_caller_not_the_body(client, alice, bob):
    # user_id in the body must be ignored on the non-admin route.
    body = client.post(
        "/api/entries", json=payload() | {"user_id": bob.id}, headers=auth(alice)
    ).json()
    assert body["user_id"] == alice.id


# --------------------------------------------------------------------------- #
# Validation
# --------------------------------------------------------------------------- #
def fields_in_error(response) -> set[str]:
    return {e["field"] for e in response.json()["errors"]}


def test_blank_name_rejected(client, alice):
    response = client.post("/api/entries", json=payload(name="   "), headers=auth(alice))
    assert response.status_code == 422
    assert "name" in fields_in_error(response)


def test_name_over_100_chars_rejected(client, alice):
    response = client.post("/api/entries", json=payload(name="a" * 101), headers=auth(alice))
    assert response.status_code == 422


def test_zero_and_negative_calories_rejected(client, alice):
    for value in (0, -5):
        response = client.post("/api/entries", json=payload(calories=value), headers=auth(alice))
        assert response.status_code == 422, value
        assert "calories" in fields_in_error(response)


def test_absurd_calories_rejected(client, alice):
    response = client.post("/api/entries", json=payload(calories=20_001), headers=auth(alice))
    assert response.status_code == 422


def test_non_numeric_calories_rejected(client, alice):
    response = client.post("/api/entries", json=payload(calories="lots"), headers=auth(alice))
    assert response.status_code == 422


def test_future_date_rejected(client, alice):
    future = (NOW + timedelta(days=1)).isoformat()
    response = client.post("/api/entries", json=payload(consumed_at=future), headers=auth(alice))
    assert response.status_code == 422
    assert "consumed_at" in fields_in_error(response)


def test_small_clock_skew_is_tolerated(client, alice):
    # Two minutes ahead is accepted; browsers and servers drift.
    soon = (NOW + timedelta(minutes=2)).isoformat()
    response = client.post("/api/entries", json=payload(consumed_at=soon), headers=auth(alice))
    assert response.status_code == 201


def test_errors_are_field_mapped(client, alice):
    response = client.post(
        "/api/entries", json={"name": "", "calories": -1}, headers=auth(alice)
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "Validation failed"
    assert fields_in_error(response) == {"name", "calories", "consumed_at"}


# --------------------------------------------------------------------------- #
# Reading, updating, deleting
# --------------------------------------------------------------------------- #
def test_list_returns_only_own_entries(client, alice, bob, make_entry):
    make_entry(alice, name="Alice food")
    make_entry(bob, name="Bob food")

    names = [e["name"] for e in client.get("/api/entries", headers=auth(alice)).json()["entries"]]
    assert names == ["Alice food"]


def test_list_is_newest_first(client, alice, make_entry):
    make_entry(alice, name="Older", hours_ago=5)
    make_entry(alice, name="Newer", hours_ago=1)

    names = [e["name"] for e in client.get("/api/entries", headers=auth(alice)).json()["entries"]]
    assert names == ["Newer", "Older"]


def test_patch_updates_only_given_fields(client, alice, make_entry):
    entry = make_entry(alice, calories=100, name="Original")
    body = client.patch(
        f"/api/entries/{entry.id}", json={"calories": 250}, headers=auth(alice)
    ).json()
    assert body["calories"] == 250
    assert body["name"] == "Original"


def test_patch_with_empty_body_is_422(client, alice, make_entry):
    entry = make_entry(alice)
    response = client.patch(f"/api/entries/{entry.id}", json={}, headers=auth(alice))
    assert response.status_code == 422


def test_patch_with_only_unknown_fields_is_422(client, alice, make_entry):
    entry = make_entry(alice)
    response = client.patch(f"/api/entries/{entry.id}", json={"bogus": 1}, headers=auth(alice))
    assert response.status_code == 422


def test_patch_still_validates(client, alice, make_entry):
    entry = make_entry(alice)
    response = client.patch(f"/api/entries/{entry.id}", json={"calories": 0}, headers=auth(alice))
    assert response.status_code == 422


def test_delete_removes_the_entry(client, alice, make_entry):
    entry = make_entry(alice)
    assert client.delete(f"/api/entries/{entry.id}", headers=auth(alice)).status_code == 204
    assert client.get(f"/api/entries/{entry.id}", headers=auth(alice)).status_code == 404


def test_missing_entry_is_404(client, alice):
    assert client.get("/api/entries/999999", headers=auth(alice)).status_code == 404


# --------------------------------------------------------------------------- #
# Cross-user isolation
# --------------------------------------------------------------------------- #
def test_other_users_entry_is_404_not_403(client, alice, bob, make_entry):
    # 403 would confirm the id exists, letting someone enumerate entries.
    entry = make_entry(bob)
    for call in (
        lambda: client.get(f"/api/entries/{entry.id}", headers=auth(alice)),
        lambda: client.patch(
            f"/api/entries/{entry.id}", json={"calories": 1}, headers=auth(alice)
        ),
        lambda: client.delete(f"/api/entries/{entry.id}", headers=auth(alice)),
    ):
        assert call().status_code == 404


def test_failed_cross_user_patch_changes_nothing(client, alice, bob, make_entry, db):
    entry = make_entry(bob, calories=500)
    client.patch(f"/api/entries/{entry.id}", json={"calories": 1}, headers=auth(alice))
    db.refresh(entry)
    assert entry.calories == 500
