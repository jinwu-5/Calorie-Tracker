"""Admin report: entries added week over week, and calories per user.

Windows are measured on consumed_at (when the food was eaten) rather than
created_at (when the row was written), so the comparison reflects eating
habits. created_at is on the table if the literal reading is preferred.
"""

from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import APP_TIMEZONE, REPORT_WINDOW_DAYS
from app.models import FoodEntry, User
from app.schemas import EntryCountComparison, ReportResponse, UserAverage


def _start_of_day_utc(day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=APP_TIMEZONE).astimezone(UTC)


def build_report(db: Session, today: date | None = None) -> ReportResponse:
    """`today` is injectable so tests can pin the window instead of mocking time."""
    window = REPORT_WINDOW_DAYS
    today = today or datetime.now(APP_TIMEZONE).date()

    # The current window includes today, so it starts window-1 days back.
    current_start = today - timedelta(days=window - 1)
    previous_start = current_start - timedelta(days=window)

    current_start_utc = _start_of_day_utc(current_start)
    previous_start_utc = _start_of_day_utc(previous_start)
    current_end_utc = _start_of_day_utc(today + timedelta(days=1))

    def count_between(start: datetime, end: datetime) -> int:
        return (
            db.query(func.count(FoodEntry.id))
            .filter(FoodEntry.consumed_at >= start, FoodEntry.consumed_at < end)
            .scalar()
        )

    current_count = count_between(current_start_utc, current_end_utc)
    previous_count = count_between(previous_start_utc, current_start_utc)

    percent_change = None
    if previous_count:
        percent_change = round((current_count - previous_count) / previous_count * 100, 1)

    rows = (
        db.query(
            User.id,
            User.name,
            func.sum(FoodEntry.calories).label("total_calories"),
            func.count(FoodEntry.id).label("entry_count"),
        )
        .join(FoodEntry, FoodEntry.user_id == User.id)
        .filter(
            FoodEntry.consumed_at >= current_start_utc,
            FoodEntry.consumed_at < current_end_utc,
        )
        .group_by(User.id, User.name)
        .order_by(func.sum(FoodEntry.calories).desc())
        .all()
    )

    per_user = [
        UserAverage(
            user_id=row.id,
            user_name=row.name,
            total_calories=int(row.total_calories),
            entry_count=int(row.entry_count),
            average_calories_per_day=round(int(row.total_calories) / window, 1),
        )
        for row in rows
    ]

    # Averaged over users who logged something. Including users with no entries
    # would drag the figure toward zero and say more about signups than eating.
    average_per_user = 0.0
    if per_user:
        average_per_user = round(sum(u.total_calories for u in per_user) / len(per_user), 1)

    return ReportResponse(
        window_days=window,
        period_start=current_start,
        period_end=today,
        entry_counts=EntryCountComparison(
            last_7_days=current_count,
            previous_7_days=previous_count,
            difference=current_count - previous_count,
            percent_change=percent_change,
        ),
        average_calories_per_user=average_per_user,
        average_calories_per_user_per_day=round(average_per_user / window, 1),
        per_user=per_user,
    )
