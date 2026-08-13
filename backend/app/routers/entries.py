from datetime import date

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import CurrentUser
from app.database import DbSession
from app.models import FoodEntry
from app.schemas import (
    FoodEntryCreate,
    FoodEntryListResponse,
    FoodEntryRead,
    FoodEntryUpdate,
)
from app.services import entries as entry_service

router = APIRouter(prefix="/api/entries", tags=["entries"])


def get_own_entry(db: Session, entry_id: int, user_id: int) -> FoodEntry:
    # 404 rather than 403 for someone else's entry, so the status code does not
    # reveal which ids exist.
    entry = db.query(FoodEntry).filter(FoodEntry.id == entry_id).first()
    if entry is None or entry.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")
    return entry


@router.get("", response_model=FoodEntryListResponse)
def list_my_entries(
    user: CurrentUser,
    db: DbSession,
    date_from: date | None = Query(default=None, description="Inclusive start date"),
    date_to: date | None = Query(default=None, description="Inclusive end date"),
) -> FoodEntryListResponse:
    """The caller's entries, newest first, with per-day calorie totals."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="'date_from' must be on or before 'date_to'",
        )

    rows = entry_service.list_entries(db, user_id=user.id, date_from=date_from, date_to=date_to)
    return FoodEntryListResponse(
        entries=rows,
        daily_summaries=entry_service.build_daily_summaries(rows, user.daily_calorie_limit),
        daily_calorie_limit=user.daily_calorie_limit,
    )


@router.post("", response_model=FoodEntryRead, status_code=status.HTTP_201_CREATED)
def create_my_entry(payload: FoodEntryCreate, user: CurrentUser, db: DbSession) -> FoodEntry:
    """Add a food entry for the caller."""
    entry = FoodEntry(
        user_id=user.id,
        name=payload.name,
        calories=payload.calories,
        consumed_at=payload.consumed_at,
    )
    db.add(entry)
    db.commit()
    return entry


@router.get("/{entry_id}", response_model=FoodEntryRead)
def get_my_entry(entry_id: int, user: CurrentUser, db: DbSession) -> FoodEntry:
    """Fetch one of the caller's entries."""
    return get_own_entry(db, entry_id, user.id)


@router.patch("/{entry_id}", response_model=FoodEntryRead)
def update_my_entry(
    entry_id: int, payload: FoodEntryUpdate, user: CurrentUser, db: DbSession
) -> FoodEntry:
    """Update name, calories or date/time. All fields optional."""
    entry = get_own_entry(db, entry_id, user.id)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(entry, field, value)
    db.commit()
    return entry


@router.delete("/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_entry(entry_id: int, user: CurrentUser, db: DbSession) -> None:
    """Delete one of the caller's entries."""
    entry = get_own_entry(db, entry_id, user.id)
    db.delete(entry)
    db.commit()
