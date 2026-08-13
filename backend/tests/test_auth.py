from tests.conftest import auth


def test_health_needs_no_token(client):
    assert client.get("/health").status_code == 200


def test_missing_token_is_401(client):
    response = client.get("/api/me")
    assert response.status_code == 401
    assert response.json()["detail"] == "Missing bearer token"


def test_unknown_token_is_401(client):
    response = client.get("/api/me", headers={"Authorization": "Bearer nope"})
    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid bearer token"


def test_wrong_scheme_is_401(client):
    response = client.get("/api/me", headers={"Authorization": "Basic dXNlcjpwYXNz"})
    assert response.status_code == 401


def test_blank_token_is_401(client):
    response = client.get("/api/me", headers={"Authorization": "Bearer    "})
    assert response.status_code == 401


def test_401_carries_www_authenticate(client):
    assert client.get("/api/me").headers["www-authenticate"] == "Bearer"


def test_valid_token_identifies_the_user(client, alice):
    body = client.get("/api/me", headers=auth(alice)).json()
    assert body["name"] == "Alice"
    assert body["role"] == "user"
    assert body["daily_calorie_limit"] == 2100


def test_role_serialises_lowercase(client, admin):
    # Guards the values_callable on the Role column: without it SQLAlchemy
    # stores "ADMIN" and the frontend's role check silently fails.
    assert client.get("/api/me", headers=auth(admin)).json()["role"] == "admin"


def test_token_is_never_returned(client, alice):
    assert "api_token" not in client.get("/api/me", headers=auth(alice)).json()


def test_rotating_a_token_takes_effect_immediately(client, alice, db):
    old = auth(alice)
    alice.api_token = "tok-rotated"
    db.flush()

    assert client.get("/api/me", headers=old).status_code == 401
    assert client.get("/api/me", headers=auth(alice)).status_code == 200
