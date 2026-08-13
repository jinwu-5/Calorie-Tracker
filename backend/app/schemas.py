from __future__ import annotations

from datetime import UTC, date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.config import MAX_CALORIES_PER_ENTRY, MAX_FOOD_NAME_LENGTH
from app.models import Role


def normalize_food_name(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = " ".join(value.split())
    if not cleaned:
        raise ValueError("Food name must not be blank")
    return cleaned


def normalize_consumed_at(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    value = value.astimezone(UTC)
    # 5 minutes of slack for clock skew between browser and server.
    if (value - datetime.now(UTC)).total_seconds() > 300:
        raise ValueError("Date/time cannot be in the future")
    return value


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: Role
    daily_calorie_limit: int


class FoodEntryBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=MAX_FOOD_NAME_LENGTH)
    calories: int = Field(..., gt=0, le=MAX_CALORIES_PER_ENTRY)
    consumed_at: datetime = Field(..., description="When the food was taken (ISO 8601)")

    # Functional form rather than a decorator, so create and update share one
    # implementation of each rule and cannot drift apart.
    _normalize_name = field_validator("name")(normalize_food_name)
    _normalize_date = field_validator("consumed_at")(normalize_consumed_at)


class FoodEntryCreate(FoodEntryBase):
    pass


class AdminFoodEntryCreate(FoodEntryBase):
    user_id: int = Field(..., gt=0)


class FoodEntryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=MAX_FOOD_NAME_LENGTH)
    calories: int | None = Field(default=None, gt=0, le=MAX_CALORIES_PER_ENTRY)
    consumed_at: datetime | None = None

    _normalize_name = field_validator("name")(normalize_food_name)
    _normalize_date = field_validator("consumed_at")(normalize_consumed_at)

    @model_validator(mode="after")
    def _at_least_one_field(self) -> FoodEntryUpdate:
        if self.name is None and self.calories is None and self.consumed_at is None:
            raise ValueError("Provide at least one field to update")
        return self


class FoodEntryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    name: str
    calories: int
    consumed_at: datetime


class DailySummary(BaseModel):
    day: date
    total_calories: int
    entry_count: int
    limit: int
    over_limit: bool


class FoodEntryListResponse(BaseModel):
    entries: list[FoodEntryRead]
    daily_summaries: list[DailySummary]
    daily_calorie_limit: int


class FoodEntryWithUser(FoodEntryRead):
    """Admin view of an entry, annotated with its owner."""

    user: UserRead


class AdminEntryListResponse(BaseModel):
    entries: list[FoodEntryWithUser]
    total: int
    limit: int
    offset: int


class EntryCountComparison(BaseModel):
    last_7_days: int
    previous_7_days: int
    difference: int
    percent_change: float | None = Field(
        default=None, description="null when the previous period had no entries"
    )


class UserAverage(BaseModel):
    user_id: int
    user_name: str
    total_calories: int
    entry_count: int
    average_calories_per_day: float


class ReportResponse(BaseModel):
    window_days: int
    period_start: date
    period_end: date
    entry_counts: EntryCountComparison
    # Both readings of "average calories per user", since the total over a week
    # is hard to compare against a daily limit.
    average_calories_per_user: float = Field(description="Total per user across the window")
    average_calories_per_user_per_day: float = Field(description="Comparable to the daily limit")
    per_user: list[UserAverage]


class FoodSuggestion(BaseModel):
    name: str
    calories: int | None = Field(default=None, description="kcal per 100 g/ml")
    brand: str | None = None
    serving_description: str | None = None
    data_type: str | None = None


class FoodSearchResponse(BaseModel):
    results: list[FoodSuggestion]
    source: str = Field(description="'fdc', or 'unavailable' when the lookup failed")
    message: str | None = None
