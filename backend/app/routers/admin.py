"""Admin-only endpoints: every user's entries, plus the weekly report."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import joinedload

from app.auth import get_current_admin
from app.database import DbSession
from app.models import FoodEntry, User
from app.schemas import (
    AdminEntryListResponse,
    AdminFoodEntryCreate,
    FoodEntryRead,
    FoodEntryUpdate,
    ReportResponse,
    UserRead,
)
from app.services import entries as entry_service
from app.services import reports

# Declared on the router, so a route added here cannot accidentally be public.
router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(get_current_admin)],
)


def get_entry(db: DbSession, entry_id: int) -> FoodEntry:
    entry = db.query(FoodEntry).filter(FoodEntry.id == entry_id).first()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entry not found")
    return entry


@router.get("/users", response_model=list[UserRead])
def list_users(db: DbSession) -> list[User]:
    """Everyone in the system, for the owner filter and the create form."""
    return db.query(User).order_by(User.id).all()


@router.get("/report", response_model=ReportResponse)
def get_report(db: DbSession) -> ReportResponse:
    """Entries this week vs last week, and calories per user."""
    return reports.build_report(db)


@router.get("/entries", response_model=AdminEntryListResponse)
def list_all_entries(
    db: DbSession,
    user_id: int | None = Query(default=None, description="Filter to one user"),
    date_from: date | None = Query(default=None, description="Inclusive start date"),
    date_to: date | None = Query(default=None, description="Inclusive end date"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> AdminEntryListResponse:
    """Every user's entries, newest first, paginated."""
    if date_from and date_to and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="'date_from' must be on or before 'date_to'",
        )

    query = entry_service.filtered_query(
        db, user_id=user_id, date_from=date_from, date_to=date_to
    )
    total = query.count()
    rows = (
        query.options(joinedload(FoodEntry.user))  # one query, not one per entry
        .order_by(FoodEntry.consumed_at.desc(), FoodEntry.id.desc())
        .limit(limit)
        .offset(offset)
        .all()
    )
    return AdminEntryListResponse(entries=rows, total=total, limit=limit, offset=offset)


@router.post("/entries", response_model=FoodEntryRead, status_code=status.HTTP_201_CREATED)
def create_entry_for_user(payload: AdminFoodEntryCreate, db: DbSession) -> FoodEntry:
    """Add an entry on behalf of any user."""
    if db.query(User).filter(User.id == payload.user_id).first() is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"No user with id {payload.user_id}",
        )

    entry = FoodEntry(
        user_id=payload.user_id,
        name=payload.name,
        calories=payload.calories,
        consumed_at=payload.consumed_at,
    )
    db.add(entry)
    db.commit()
    return entry


@router.patch("/entries/{entry_id}", response_model=FoodEntryRead)
def update_any_entry(entry_id: int, payload: FoodEntryUpdate, db: DbSession) -> FoodEntry:
    """Update any user's entry."""
    entry = get_entry(db, entry_id)
    for field, value in payload.model_dump(exclude_unset=True, exclude_none=True).items():
        setattr(entry, field, value)
    db.commit()
    return entry


@router.delete("/entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_any_entry(entry_id: int, db: DbSession) -> None:
    """Delete any user's entry."""
    entry = get_entry(db, entry_id)
    db.delete(entry)
    db.commit()
