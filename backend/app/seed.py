"""Demo users and 14 days of sample entries.

Idempotent: users are matched on email and their entries rebuilt. Spans two
weeks so the admin report has a previous-7-days bucket to compare against.
"""

import random
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta

from app.config import (
    APP_TIMEZONE,
    DEFAULT_DAILY_CALORIE_LIMIT,
    SEED_ADMIN_TOKEN,
    SEED_USER2_TOKEN,
    SEED_USER_TOKEN,
)
from app.database import SessionLocal, init_db
from app.models import FoodEntry, Role, User

BREAKFASTS = [
    ("Oatmeal with banana", 320),
    ("Scrambled eggs on toast", 430),
    ("Greek yogurt with honey", 240),
    ("Blueberry muffin", 380),
    ("Avocado toast", 290),
]
LUNCHES = [
    ("Chicken caesar salad", 620),
    ("Turkey sandwich", 540),
    ("Vegetable burrito", 710),
    ("Sushi bento box", 580),
    ("Tomato soup and bread", 400),
]
DINNERS = [
    ("Grilled salmon with rice", 680),
    ("Spaghetti bolognese", 850),
    ("Margherita pizza", 980),
    ("Beef stir fry", 720),
    ("Roast chicken and potatoes", 760),
]
SNACKS = [
    ("Banana", 105),
    ("Almonds (30 g)", 170),
    ("Dark chocolate square", 90),
    ("Cappuccino", 120),
    ("Protein bar", 220),
    ("Apple", 95),
]

@dataclass(frozen=True)
class DemoUser:
    name: str
    email: str
    role: Role
    token: str
    limit: int
    # Scales every meal, so Alice breaches the limit regularly and Bob rarely does.
    appetite: float


DEMO_USERS = [
    DemoUser("Alice Johnson", "alice@example.com", Role.USER, SEED_USER_TOKEN,
             DEFAULT_DAILY_CALORIE_LIMIT, 1.15),
    # 2500 differs from the default, to exercise the per-user override.
    DemoUser("Bob Martinez", "bob@example.com", Role.USER, SEED_USER2_TOKEN, 2500, 0.85),
    DemoUser("Rita Admin", "admin@example.com", Role.ADMIN, SEED_ADMIN_TOKEN,
             DEFAULT_DAILY_CALORIE_LIMIT, 0.95),
]

DAYS_OF_HISTORY = 14


def at(day: date, hour: int, minute: int) -> datetime:
    return datetime.combine(day, time(hour, minute), tzinfo=APP_TIMEZONE).astimezone(UTC)


def entries_for_day(
    user_id: int, day: date, appetite: float, rng: random.Random, cutoff: datetime
) -> list[FoodEntry]:
    meals = [
        (rng.choice(BREAKFASTS), 8, 15),
        (rng.choice(LUNCHES), 12, 45),
        (rng.choice(DINNERS), 19, 20),
    ]
    for _ in range(rng.randint(1, 3)):
        meals.append((rng.choice(SNACKS), rng.choice([10, 15, 16, 21]), rng.choice([0, 30])))

    # Vary whole days, not just items, so some clearly breach the limit.
    day_factor = rng.uniform(0.8, 1.3)

    entries = []
    for (name, calories), hour, minute in meals:
        when = at(day, hour, minute)
        # Skip meals that have not happened yet. The API rejects a future
        # consumed_at, so seeded data must not contain one either.
        if when > cutoff:
            continue
        entries.append(
            FoodEntry(
                user_id=user_id,
                name=name,
                calories=max(1, round(calories * appetite * day_factor * rng.uniform(0.9, 1.1))),
                consumed_at=when,
            )
        )
    return entries


def main() -> None:
    print(f"Seeding demo data (timezone: {APP_TIMEZONE})...")
    init_db()

    rng = random.Random(20240812)  # fixed, so demo numbers are stable between runs
    now = datetime.now(UTC)
    today = now.astimezone(APP_TIMEZONE).date()
    db = SessionLocal()

    try:
        for spec in DEMO_USERS:
            user = db.query(User).filter(User.email == spec.email).first()
            if user is None:
                user = User(name=spec.name, email=spec.email)
                db.add(user)
            user.role = spec.role
            user.api_token = spec.token
            user.daily_calorie_limit = spec.limit
            # A new user has no id until flushed, and the lines below read
            # user.id while building their queries.
            db.flush()

            db.query(FoodEntry).filter(FoodEntry.user_id == user.id).delete()

            for offset in range(DAYS_OF_HISTORY):
                # Skip the odd day so the data does not look generated.
                if offset and rng.random() < 0.15:
                    continue
                day = today - timedelta(days=offset)
                db.add_all(entries_for_day(user.id, day, spec.appetite, rng, now))

        db.commit()

        for spec in DEMO_USERS:
            user = db.query(User).filter(User.email == spec.email).one()
            count = db.query(FoodEntry).filter(FoodEntry.user_id == user.id).count()
            print(
                f"  {user.name:<15} {user.role.value:<6} limit={user.daily_calorie_limit:<5} "
                f"entries={count:<4} token={user.api_token}"
            )
    finally:
        db.close()

    print("Done.")


if __name__ == "__main__":
    main()
