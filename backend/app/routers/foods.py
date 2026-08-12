from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.schemas import FoodSearchResponse
from app.services import fdc

# Auth declared on the router: these routes need a valid token but never the
# user object itself.
router = APIRouter(
    prefix="/api/foods",
    tags=["foods"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/search", response_model=FoodSearchResponse)
def search_foods(
    q: str = Query(min_length=2, max_length=100, description="Search term"),
    limit: int = Query(default=10, ge=1, le=25),
) -> FoodSearchResponse:
    """Suggest food names and calorie values.

    Always 200. If FDC is unreachable the results are empty and `source` is
    `"unavailable"`, so the client can fall back to manual entry.
    """
    return fdc.search_foods(q, limit=limit)
