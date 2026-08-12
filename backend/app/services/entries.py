from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy.orm import Query, Session

from app.config import APP_TIMEZONE
from app.models import FoodEntry
from app.schemas import DailySummary


def day_bounds_utc(
    day_from: date | None, day_to: date | None
) -> tuple[datetime | None, datetime | None]:
    """Local calendar dates to a UTC range.

    date_to is inclusive for the caller, so the upper bound moves to the start
    of the next day and is compared with `<`.
    """
    tz = APP_TIMEZONE
    start = datetime.combine(day_from, time.min, tzinfo=tz).astimezone(UTC) if day_from else None
    end = (
        datetime.combine(day_to + timedelta(days=1), time.min, tzinfo=tz).astimezone(UTC)
        if day_to
        else None
    )
    return start, end


def filtered_query(
    db: Session,
    *,
    user_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> Query:
    query = db.query(FoodEntry)
    if user_id is not None:
        query = query.filter(FoodEntry.user_id == user_id)

    start, end = day_bounds_utc(date_from, date_to)
    if start is not None:
        query = query.filter(FoodEntry.consumed_at >= start)
    if end is not None:
        query = query.filter(FoodEntry.consumed_at < end)
    return query


def list_entries(
    db: Session,
    *,
    user_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
) -> list[FoodEntry]:
    query = filtered_query(db, user_id=user_id, date_from=date_from, date_to=date_to)
    return query.order_by(FoodEntry.consumed_at.desc(), FoodEntry.id.desc()).all()


def local_day(moment: datetime) -> date:
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(APP_TIMEZONE).date()


def build_daily_summaries(entries: list[FoodEntry], limit: int) -> list[DailySummary]:
    """Per-day totals, newest first, flagging days over the limit."""
    totals: dict[date, int] = defaultdict(int)
    counts: dict[date, int] = defaultdict(int)

    for entry in entries:
        day = local_day(entry.consumed_at)
        totals[day] += entry.calories
        counts[day] += 1

    return [
        DailySummary(
            day=day,
            total_calories=totals[day],
            entry_count=counts[day],
            limit=limit,
            over_limit=totals[day] > limit,
        )
        for day in sorted(totals, reverse=True)
    ]
