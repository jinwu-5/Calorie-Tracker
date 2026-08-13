"""The report's arithmetic, on data built specifically for each assertion.

build_report takes `today` so the windows can be pinned rather than mocked.
"""

from datetime import UTC, date, datetime, time, timedelta

from app.models import FoodEntry
from app.services.reports import build_report
from tests.conftest import auth

TODAY = date(2026, 6, 15)


def at_noon(day: date) -> datetime:
    return datetime.combine(day, time(12, 0), tzinfo=UTC)


def add(db, user, days_before: int, calories: int = 100):
    entry = FoodEntry(
        user_id=user.id,
        name="Food",
        calories=calories,
        consumed_at=at_noon(TODAY - timedelta(days=days_before)),
    )
    db.add(entry)
    db.flush()
    return entry


def test_window_covers_seven_days_including_today(db, alice):
    add(db, alice, 0)  # today, in
    add(db, alice, 6)  # sixth day back, in
    add(db, alice, 7)  # seventh day back, previous window

    report = build_report(db, today=TODAY)
    assert report.entry_counts.last_7_days == 2
    assert report.entry_counts.previous_7_days == 1
    assert report.period_start == TODAY - timedelta(days=6)
    assert report.period_end == TODAY


def test_previous_window_is_the_seven_days_before(db, alice):
    for offset in (7, 10, 13):
        add(db, alice, offset)
    add(db, alice, 14)  # older than both windows

    report = build_report(db, today=TODAY)
    assert report.entry_counts.last_7_days == 0
    assert report.entry_counts.previous_7_days == 3


def test_difference_and_percent_change(db, alice):
    for _ in range(6):
        add(db, alice, 1)
    for _ in range(4):
        add(db, alice, 8)

    counts = build_report(db, today=TODAY).entry_counts
    assert counts.last_7_days == 6
    assert counts.previous_7_days == 4
    assert counts.difference == 2
    assert counts.percent_change == 50.0


def test_percent_change_is_null_when_previous_week_was_empty(db, alice):
    add(db, alice, 1)
    counts = build_report(db, today=TODAY).entry_counts
    assert counts.previous_7_days == 0
    assert counts.percent_change is None


def test_decline_is_negative(db, alice):
    add(db, alice, 1)
    for _ in range(4):
        add(db, alice, 8)

    counts = build_report(db, today=TODAY).entry_counts
    assert counts.difference == -3
    assert counts.percent_change == -75.0


def test_per_user_totals_and_daily_average(db, alice, bob):
    add(db, alice, 1, calories=1000)
    add(db, alice, 2, calories=400)
    add(db, bob, 1, calories=700)

    report = build_report(db, today=TODAY)
    by_id = {u.user_id: u for u in report.per_user}

    assert by_id[alice.id].total_calories == 1400
    assert by_id[alice.id].entry_count == 2
    assert by_id[alice.id].average_calories_per_day == 200.0  # 1400 / 7
    assert by_id[bob.id].total_calories == 700


def test_average_across_users(db, alice, bob):
    add(db, alice, 1, calories=1400)
    add(db, bob, 1, calories=700)

    report = build_report(db, today=TODAY)
    assert report.average_calories_per_user == 1050.0  # (1400 + 700) / 2
    assert report.average_calories_per_user_per_day == 150.0  # 1050 / 7


def test_users_with_no_entries_are_excluded(db, alice, bob):
    # Including them would drag the average toward zero and say more about
    # signups than about eating.
    add(db, alice, 1, calories=1400)

    report = build_report(db, today=TODAY)
    assert [u.user_id for u in report.per_user] == [alice.id]
    assert report.average_calories_per_user == 1400.0


def test_per_user_is_sorted_by_total_descending(db, alice, bob, admin):
    add(db, alice, 1, calories=500)
    add(db, bob, 1, calories=900)
    add(db, admin, 1, calories=700)

    totals = [u.total_calories for u in build_report(db, today=TODAY).per_user]
    assert totals == [900, 700, 500]


def test_empty_database_does_not_divide_by_zero(db):
    report = build_report(db, today=TODAY)
    assert report.entry_counts.last_7_days == 0
    assert report.average_calories_per_user == 0.0
    assert report.average_calories_per_user_per_day == 0.0
    assert report.per_user == []


def test_report_endpoint_matches_the_service(client, admin, alice, db):
    add(db, alice, 1, calories=500)
    body = client.get("/api/admin/report", headers=auth(admin)).json()
    assert body["window_days"] == 7
    assert "entry_counts" in body
    assert "per_user" in body
