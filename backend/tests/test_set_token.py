"""Token rotation.

The blank-token case is a regression test: a whitespace-only token used to be
stored verbatim, and because auth.py strips the incoming token, that left the
user with no string capable of authenticating.
"""

import pytest

from app.set_token import normalize_new_token
from tests.conftest import auth


def test_a_given_token_is_used_as_is():
    assert normalize_new_token("my-token") == "my-token"


def test_surrounding_whitespace_is_stripped():
    assert normalize_new_token("  my-token  ") == "my-token"


@pytest.mark.parametrize("blank", ["", "   ", "\t", "\n", "  \t \n "])
def test_blank_tokens_are_rejected(blank):
    with pytest.raises(ValueError, match="must not be blank"):
        normalize_new_token(blank)


def test_omitting_the_token_generates_a_strong_one():
    token = normalize_new_token(None)
    assert len(token) >= 32
    assert token.strip() == token


def test_generated_tokens_differ():
    assert normalize_new_token(None) != normalize_new_token(None)


def test_a_stored_token_can_actually_authenticate(client, alice, db):
    # The end the bug broke: whatever gets stored must work as a bearer token.
    alice.api_token = normalize_new_token("  padded-token  ")
    db.flush()

    assert client.get(
        "/api/me", headers={"Authorization": "Bearer padded-token"}
    ).status_code == 200
    assert client.get(
        "/api/me", headers={"Authorization": "Bearer   padded-token   "}
    ).status_code == 200


def test_old_token_stops_working_after_rotation(client, alice, db):
    old = auth(alice)
    alice.api_token = normalize_new_token("brand-new")
    db.flush()

    assert client.get("/api/me", headers=old).status_code == 401
    assert client.get("/api/me", headers=auth(alice)).status_code == 200
