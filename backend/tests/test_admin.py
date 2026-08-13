from datetime import UTC, datetime, timedelta

from tests.conftest import auth

ADMIN_PATHS = ["/api/admin/users", "/api/admin/entries", "/api/admin/report"]


# --------------------------------------------------------------------------- #
# Authorization
# --------------------------------------------------------------------------- #
def test_regular_user_gets_403_on_every_admin_route(client, alice):
    for path in ADMIN_PATHS:
        assert client.get(path, headers=auth(alice)).status_code == 403, path


def test_regular_user_cannot_write_through_admin_routes(client, alice, bob, make_entry):
    entry = make_entry(bob)
    body = {
        "user_id": bob.id,
        "name": "Sneaky",
        "calories": 100,
        "consumed_at": datetime.now(UTC).isoformat(),
    }
    assert client.post("/api/admin/entries", json=body, headers=auth(alice)).status_code == 403
    assert client.patch(
        f"/api/admin/entries/{entry.id}", json={"calories": 1}, headers=auth(alice)
    ).status_code == 403
    assert client.delete(
        f"/api/admin/entries/{entry.id}", headers=auth(alice)
    ).status_code == 403


def test_admin_routes_need_a_token_at_all(client):
    for path in ADMIN_PATHS:
        assert client.get(path).status_code == 401, path


def test_admin_gets_through(client, admin):
    for path in ADMIN_PATHS:
        assert client.get(path, headers=auth(admin)).status_code == 200, path


# --------------------------------------------------------------------------- #
# Managing everyone's entries
# --------------------------------------------------------------------------- #
def test_admin_sees_all_users_entries(client, admin, alice, bob, make_entry):
    make_entry(alice, name="Alice food")
    make_entry(bob, name="Bob food")

    body = client.get("/api/admin/entries", headers=auth(admin)).json()
    names = {e["name"] for e in body["entries"]}
    assert {"Alice food", "Bob food"} <= names


def test_entries_carry_their_owner(client, admin, alice, make_entry):
    make_entry(alice, name="Owned")
    body = client.get("/api/admin/entries", headers=auth(admin)).json()
    entry = next(e for e in body["entries"] if e["name"] == "Owned")
    assert entry["user"]["name"] == "Alice"
    assert entry["user"]["id"] == alice.id


def test_filter_by_user(client, admin, alice, bob, make_entry):
    make_entry(alice, name="Alice food")
    make_entry(bob, name="Bob food")

    body = client.get(f"/api/admin/entries?user_id={bob.id}", headers=auth(admin)).json()
    assert {e["name"] for e in body["entries"]} == {"Bob food"}
    assert body["total"] == 1


def test_pagination(client, admin, alice, make_entry):
    for i in range(5):
        make_entry(alice, name=f"Entry {i}", hours_ago=i + 1)

    page = client.get("/api/admin/entries?limit=2&offset=0", headers=auth(admin)).json()
    assert len(page["entries"]) == 2
    assert page["total"] == 5

    rest = client.get("/api/admin/entries?limit=2&offset=4", headers=auth(admin)).json()
    assert len(rest["entries"]) == 1
    assert rest["total"] == 5


def test_admin_creates_an_entry_for_another_user(client, admin, alice):
    body = {
        "user_id": alice.id,
        "name": "Added by admin",
        "calories": 400,
        "consumed_at": (datetime.now(UTC) - timedelta(hours=1)).isoformat(),
    }
    response = client.post("/api/admin/entries", json=body, headers=auth(admin))
    assert response.status_code == 201
    assert response.json()["user_id"] == alice.id


def test_creating_for_an_unknown_user_is_422(client, admin):
    body = {
        "user_id": 999999,
        "name": "Ghost",
        "calories": 100,
        "consumed_at": datetime.now(UTC).isoformat(),
    }
    assert client.post("/api/admin/entries", json=body, headers=auth(admin)).status_code == 422


def test_admin_create_still_validates(client, admin, alice):
    body = {
        "user_id": alice.id,
        "name": "  ",
        "calories": 0,
        "consumed_at": datetime.now(UTC).isoformat(),
    }
    assert client.post("/api/admin/entries", json=body, headers=auth(admin)).status_code == 422


def test_admin_updates_and_deletes_any_entry(client, admin, alice, make_entry):
    entry = make_entry(alice, calories=100)

    updated = client.patch(
        f"/api/admin/entries/{entry.id}", json={"calories": 750}, headers=auth(admin)
    )
    assert updated.status_code == 200
    assert updated.json()["calories"] == 750

    assert client.delete(f"/api/admin/entries/{entry.id}", headers=auth(admin)).status_code == 204


def test_admin_missing_entry_is_404(client, admin):
    assert client.patch(
        "/api/admin/entries/999999", json={"calories": 1}, headers=auth(admin)
    ).status_code == 404
    assert client.delete("/api/admin/entries/999999", headers=auth(admin)).status_code == 404


def test_admin_inverted_date_range_is_422(client, admin):
    response = client.get(
        "/api/admin/entries?date_from=2026-08-09&date_to=2026-08-01", headers=auth(admin)
    )
    assert response.status_code == 422
