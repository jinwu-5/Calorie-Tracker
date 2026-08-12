from collections.abc import Generator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import DATABASE_URL


class Base(DeclarativeBase):
    pass


engine = create_engine(DATABASE_URL, pool_pre_ping=True)
# expire_on_commit=False keeps loaded attributes readable after commit, so the
# routers can return an object straight to FastAPI without re-querying it.
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


DbSession = Annotated[Session, Depends(get_db)]


def init_db() -> None:
    # Must stay inside the function: models.py imports Base from this file, so
    # a top-level import here is circular.
    from app import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
