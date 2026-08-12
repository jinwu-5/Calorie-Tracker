from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.config import DEFAULT_DAILY_CALORIE_LIMIT, MAX_FOOD_NAME_LENGTH
from app.database import Base


class Role(StrEnum):
    USER = "user"
    ADMIN = "admin"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    role: Mapped[Role] = mapped_column(
        # values_callable stores the values ("user"/"admin"). Without it
        # SQLAlchemy stores the member names ("USER"/"ADMIN") and the API would
        # return a role the frontend does not recognise.
        Enum(Role, name="user_role", values_callable=lambda e: [m.value for m in e]),
        nullable=False,
        default=Role.USER,
    )
    api_token: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    # Overrides config.DEFAULT_DAILY_CALORIE_LIMIT for this user.
    daily_calorie_limit: Mapped[int] = mapped_column(
        Integer, nullable=False, default=DEFAULT_DAILY_CALORIE_LIMIT
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    entries: Mapped[list["FoodEntry"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )

    __table_args__ = (CheckConstraint("daily_calorie_limit > 0", name="ck_users_limit_positive"),)

    @property
    def is_admin(self) -> bool:
        return self.role is Role.ADMIN


class FoodEntry(Base):
    __tablename__ = "food_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(MAX_FOOD_NAME_LENGTH), nullable=False)
    calories: Mapped[int] = mapped_column(Integer, nullable=False)
    # UTC. Grouped into calendar days using config.APP_TIMEZONE.
    consumed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    user: Mapped[User] = relationship(back_populates="entries")

    __table_args__ = (
        CheckConstraint("calories > 0", name="ck_entries_calories_positive"),
        # Covers lookups by user_id too, so no separate index on the FK.
        Index("ix_food_entries_user_consumed", "user_id", "consumed_at"),
    )
