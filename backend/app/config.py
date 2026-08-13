import os
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

# Loads backend/.env into the process environment. Variables already set in the
# real environment win, so production can set them directly and ship no file.
load_dotenv()

# Input limits, enforced in schemas.py and mirrored by the frontend form.
MAX_FOOD_NAME_LENGTH = 100
MAX_CALORIES_PER_ENTRY = 20_000

# The admin report compares this many days against the same number before it.
REPORT_WINDOW_DAYS = 7

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql+psycopg://calorie:calorie@localhost:55432/calorie_tracker"
)

SEED_USER_TOKEN = os.getenv("SEED_USER_TOKEN", "user-token-alice")
SEED_USER2_TOKEN = os.getenv("SEED_USER2_TOKEN", "user-token-bob")
SEED_ADMIN_TOKEN = os.getenv("SEED_ADMIN_TOKEN", "admin-token-root")

# Global default. Individual users override it via users.daily_calorie_limit.
DEFAULT_DAILY_CALORIE_LIMIT = int(os.getenv("DEFAULT_DAILY_CALORIE_LIMIT", "2100"))

# Decides which calendar day an entry counts toward. Entries are stored in UTC.
# ZoneInfo raises at import if the name is misspelled.
APP_TIMEZONE = ZoneInfo(os.getenv("APP_TIMEZONE", "UTC"))

FDC_API_KEY = os.getenv("FDC_API_KEY", "DEMO_KEY")
FDC_BASE_URL = os.getenv("FDC_BASE_URL", "https://api.nal.usda.gov/fdc/v1")
FDC_TIMEOUT_SECONDS = float(os.getenv("FDC_TIMEOUT_SECONDS", "6"))

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]
