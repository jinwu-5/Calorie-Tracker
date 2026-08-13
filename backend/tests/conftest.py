"""Test fixtures.

Tests run against a real PostgreSQL database rather than SQLite, because the
app depends on behaviour SQLite does not share: timestamptz, native enums and
CHECK constraints. The Postgres container must be running (`make db-up`).

Each test gets a transaction that is rolled back afterwards, so tests neither
see each other's data nor leave anything behind.
"""

import os

# Must be set before app.config is imported: load_dotenv() does not overwrite
# variables that already exist, so these win over backend/.env.
os.environ["DATABASE_URL"] = (
    "postgresql+psycopg://calorie:calorie@localhost:55432/calorie_tracker_test"
)
os.environ["APP_TIMEZONE"] = "UTC"  # pinned so date assertions are stable

from datetime import UTC, datetime, timedelta  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.database import Base, engine, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import FoodEntry, Role, User  # noqa: E402

ADMIN_URL = "postgresql+psycopg://calorie:calorie@localhost:55432/postgres"
TEST_DB = "calorie_tracker_test"


@pytest.fixture(scope="session", autouse=True)
def test_database():
    """Create the test database once, drop it at the end."""
    admin = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)"))
        conn.execute(text(f"CREATE DATABASE {TEST_DB}"))
    admin.dispose()

    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()

    admin = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)"))
    admin.dispose()


@pytest.fixture
def db():
    """A session wrapped in a transaction that is rolled back after each test."""
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture
def client(db):
    """TestClient sharing the test's transaction, so requests roll back too."""
    app.dependency_overrides[get_db] = lambda: db
    # Not used as a context manager on purpose: that would run the lifespan and
    # call init_db() against whatever DATABASE_URL points at.
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def alice(db) -> User:
    user = User(
        name="Alice", email="alice@test.local", role=Role.USER,
        api_token="tok-alice", daily_calorie_limit=2100,
    )
    db.add(user)
    db.flush()
    return user


@pytest.fixture
def bob(db) -> User:
    user = User(
        name="Bob", email="bob@test.local", role=Role.USER,
        api_token="tok-bob", daily_calorie_limit=2500,
    )
    db.add(user)
    db.flush()
    return user


@pytest.fixture
def admin(db) -> User:
    user = User(
        name="Root", email="admin@test.local", role=Role.ADMIN,
        api_token="tok-admin", daily_calorie_limit=2100,
    )
    db.add(user)
    db.flush()
    return user


def auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {user.api_token}"}


@pytest.fixture
def make_entry(db):
    """Create an entry at an offset from now, in whole hours."""

    def _make(user: User, calories: int = 100, hours_ago: int = 1, name: str = "Test food"):
        entry = FoodEntry(
            user_id=user.id,
            name=name,
            calories=calories,
            consumed_at=datetime.now(UTC) - timedelta(hours=hours_ago),
        )
        db.add(entry)
        db.flush()
        return entry

    return _make
