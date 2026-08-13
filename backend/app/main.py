import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import CORS_ORIGINS
from app.database import init_db
from app.routers import admin, entries, foods, users

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Calorie Tracker API",
    description=(
        "Authenticate with a static per-user bearer token: "
        "`Authorization: Bearer <token>`. Tokens are created by `make seed`."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Flatten Pydantic errors so the frontend can map `field` onto its inputs."""
    errors = []
    for error in exc.errors():
        path = [str(p) for p in error["loc"] if p not in ("body", "query")]
        errors.append(
            {
                "field": ".".join(path) or "request",
                "message": error["msg"].removeprefix("Value error, "),
            }
        )
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": "Validation failed", "errors": errors},
    )


app.include_router(users.router)
app.include_router(entries.router)
app.include_router(foods.router)
app.include_router(admin.router)


@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}
