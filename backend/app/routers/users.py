from fastapi import APIRouter

from app.auth import CurrentUser
from app.models import User
from app.schemas import UserRead

router = APIRouter(prefix="/api", tags=["users"])


@router.get("/me", response_model=UserRead)
def read_current_user(user: CurrentUser) -> User:
    """Who the current token belongs to, their role and calorie limit."""
    return user
