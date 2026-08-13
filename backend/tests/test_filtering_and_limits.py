"""Date filtering, per-day totals and the calorie limit warning.

APP_TIMEZONE is pinned to UTC in conftest, so local days line up with the
stored UTC instants and the assertions below are unambiguous.
"""

from datetime import UTC, datetime, timedelta

from app.models import FoodEntry
from tests.conftest import auth


def entry_at(db, user, when: datetime, calories: int = 100, name: str = "Food"):
    entry = FoodEntry(user_id=user.id, name=name, calories=calories, consumed_at=when)
    db.add(entry)
    db.flush()
    return entry


def day(offset_days: int = 0, hour: int = 12) -> datetime:
    base = datetime.now(UTC).replace(hour=hour, minute=0, second=0, microsecond=0)
    return base - timedelta(days=offset_days)


# --------------------------------------------------------------------------- #
# Filtering
# --------------------------------------------------------------------------- #
def test_both_bounds_are_inclusive(client, alice, db):
    entry_at(db, alice, day(3), name="three")
    entry_at(db, alice, day(2), name="two")
    entry_at(db, alice, day(1), name="one")

    start = day(3).date().isoformat()
    end = day(1).date().isoformat()
    body = client.get(
        f"/api/entries?date_from={start}&date_to={end}", headers=auth(alice)
    ).json()
    assert {e["name"] for e in body["entries"]} == {"one", "two", "three"}


def test_range_excludes_outside_days(client, alice, db):
    entry_at(db, alice, day(5), name="outside")
    entry_at(db, alice, day(2), name="inside")

    target = day(2).date().isoformat()
    body = client.get(
        f"/api/entries?date_from={target}&date_to={target}", headers=auth(alice)
    ).json()
    assert [e["name"] for e in body["entries"]] == ["inside"]


def test_last_second_of_the_end_day_is_included(client, alice, db):
    # The upper bound is exclusive midnight-next-day, not 23:59:59.
    late = day(1).replace(hour=23, minute=59, second=59)
    entry_at(db, alice, late, name="just before midnight")

    target = late.date().isoformat()
    body = client.get(
        f"/api/entries?date_from={target}&date_to={target}", headers=auth(alice)
    ).json()
    assert [e["name"] for e in body["entries"]] == ["just before midnight"]


def test_open_ended_range(client, alice, db):
    entry_at(db, alice, day(10), name="old")
    entry_at(db, alice, day(1), name="recent")

    start = day(2).date().isoformat()
    body = client.get(f"/api/entries?date_from={start}", headers=auth(alice)).json()
    assert [e["name"] for e in body["entries"]] == ["recent"]


def test_inverted_range_is_422(client, alice):
    response = client.get(
        "/api/entries?date_from=2026-08-09&date_to=2026-08-01", headers=auth(alice)
    )
    assert response.status_code == 422


def test_same_from_and_to_is_allowed(client, alice):
    response = client.get(
        "/api/entries?date_from=2026-08-09&date_to=2026-08-09", headers=auth(alice)
    )
    assert response.status_code == 200


# --------------------------------------------------------------------------- #
# Daily totals and the limit
# --------------------------------------------------------------------------- #
def test_totals_are_summed_per_day(client, alice, db):
    entry_at(db, alice, day(0, hour=8), calories=500)
    entry_at(db, alice, day(0, hour=13), calories=700)
    entry_at(db, alice, day(1, hour=13), calories=300)

    summaries = client.get("/api/entries", headers=auth(alice)).json()["daily_summaries"]
    today = summaries[0]
    assert today["total_calories"] == 1200
    assert today["entry_count"] == 2


def test_under_the_limit_is_not_flagged(client, alice, db):
    entry_at(db, alice, day(0), calories=2000)
    summary = client.get("/api/entries", headers=auth(alice)).json()["daily_summaries"][0]
    assert summary["over_limit"] is False


def test_exactly_at_the_limit_is_not_over(client, alice, db):
    entry_at(db, alice, day(0), calories=2100)
    summary = client.get("/api/entries", headers=auth(alice)).json()["daily_summaries"][0]
    assert summary["total_calories"] == 2100
    assert summary["over_limit"] is False


def test_one_calorie_over_is_flagged(client, alice, db):
    entry_at(db, alice, day(0), calories=2101)
    summary = client.get("/api/entries", headers=auth(alice)).json()["daily_summaries"][0]
    assert summary["over_limit"] is True


def test_limit_is_per_user(client, alice, bob, db):
    # 2200 is over Alice's 2100 but under Bob's 2500.
    entry_at(db, alice, day(0), calories=2200)
    entry_at(db, bob, day(0), calories=2200)

    alice_summary = client.get("/api/entries", headers=auth(alice)).json()
    bob_summary = client.get("/api/entries", headers=auth(bob)).json()

    assert alice_summary["daily_calorie_limit"] == 2100
    assert alice_summary["daily_summaries"][0]["over_limit"] is True
    assert bob_summary["daily_calorie_limit"] == 2500
    assert bob_summary["daily_summaries"][0]["over_limit"] is False


def test_summaries_are_newest_first(client, alice, db):
    entry_at(db, alice, day(2))
    entry_at(db, alice, day(0))
    entry_at(db, alice, day(1))

    body = client.get("/api/entries", headers=auth(alice)).json()
    days = [s["day"] for s in body["daily_summaries"]]
    assert days == sorted(days, reverse=True)


def test_summaries_respect_the_filter(client, alice, db):
    entry_at(db, alice, day(5), calories=999)
    entry_at(db, alice, day(0), calories=100)

    today = day(0).date().isoformat()
    body = client.get(
        f"/api/entries?date_from={today}&date_to={today}", headers=auth(alice)
    ).json()
    assert len(body["daily_summaries"]) == 1
    assert body["daily_summaries"][0]["total_calories"] == 100
