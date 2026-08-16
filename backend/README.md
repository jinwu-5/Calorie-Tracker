# Calorie Tracker API

FastAPI and PostgreSQL backend for a calorie tracking app. Users log what they
ate and the API tracks it against a daily limit.

The React frontend that consumes this lives in `../frontend`.

## Tests

```bash
make test-backend
```

103 tests covering auth, ownership, validation, date filtering, the calorie
limit, admin authorization, the report arithmetic, and the FDC client. They run
against a real PostgreSQL database (created and dropped per session, one
transaction rolled back per test), so `make db-up` has to be running first.
SQLite would be quicker but wouldn't exercise timestamptz, native enums, or the
CHECK constraints.

Network calls to FDC are mocked with respx, so the suite never touches the real
API.

## Running it

You'll need Docker, [uv](https://docs.astral.sh/uv/), and Python 3.12 (uv
installs it for you). From the repo root:

```bash
make install-backend
make db-up
make seed
make backend
```

API on http://localhost:8000, Swagger docs at `/docs`. Quick check:

```bash
curl -H "Authorization: Bearer user-token-alice" localhost:8000/api/entries
```

## Tokens

There's no login. Each user has a fixed token stored in `users.api_token`,
written by the seed script, sent as a bearer token:

```
Authorization: Bearer user-token-alice
```

The seeded users:

| Token | User | Role | Daily limit |
| --- | --- | --- | --- |
| `user-token-alice` | Alice Johnson | user | 2100 |
| `user-token-bob` | Bob Martinez | user | 2500 |
| `admin-token-root` | Rita Admin | admin | 2100 |

Bob's limit is different on purpose, so you can see the per-user override doing
something.

To change a token:

```bash
make set-token email=alice@example.com token=whatever-you-want
make set-token email=alice@example.com     # generates a random one
make tokens                                # list them
```

The old token stops working on the next request, no restart needed, and nothing
else is touched. Don't use `make seed` to rotate a token: it also rebuilds all
the sample entries, so anything you added during a demo disappears.

Missing or unknown tokens get a 401. Asking for another user's entry gets a 404
rather than a 403, so you can't discover which entry IDs exist by watching the
status code change.

## Configuration

Settings live in `backend/.env`, copied from `.env.example`. The ones you're
likely to touch:

| Variable | Default | |
| --- | --- | --- |
| `DEFAULT_DAILY_CALORIE_LIMIT` | 2100 | Global calorie threshold |
| `APP_TIMEZONE` | America/Los_Angeles | Which timezone decides "a day" |
| `FDC_API_KEY` | DEMO_KEY | USDA FoodData Central key |
| `DATABASE_URL` | localhost:55432 | Postgres runs on 55432, not 5432 |

Values are read once at import, so restart the server after editing `.env`.

**The calorie limit** can be changed globally with `DEFAULT_DAILY_CALORIE_LIMIT`,
or for one person by setting their `users.daily_calorie_limit` column. The seed
script does the latter for Bob. There's no UI for it, which the task says is
fine.

**Get a real FDC key** before demoing. `DEMO_KEY` is shared and rate limited, and
it will run out at the worst moment. Free signup at
https://fdc.nal.usda.gov/api-key-signup.html, then set `FDC_API_KEY`. No code
change. When the lookup fails the endpoint still returns 200 with
`source: "unavailable"` and no results, so the user can just type the values in.

## Endpoints

| | | |
| --- | --- | --- |
| GET | `/health` | No auth |
| GET | `/api/me` | Current user, role, calorie limit |
| GET | `/api/entries` | Own entries plus per-day totals |
| POST | `/api/entries` | Add one |
| GET | `/api/entries/{id}` | |
| PATCH | `/api/entries/{id}` | Partial update |
| DELETE | `/api/entries/{id}` | |
| GET | `/api/foods/search` | Autocomplete via FDC |
| GET | `/api/admin/users` | Admin only |
| GET | `/api/admin/entries` | Everyone's entries, paginated |
| POST | `/api/admin/entries` | Add on behalf of a user |
| PATCH | `/api/admin/entries/{id}` | |
| DELETE | `/api/admin/entries/{id}` | |
| GET | `/api/admin/report` | This week vs last week |

`GET /api/entries` takes `date_from` and `date_to` as `YYYY-MM-DD`. Both are
inclusive and either can be left off. Passing a `date_from` later than `date_to`
is a 422.

The list response carries the daily roll-up so the UI never has to add calories
up itself:

```json
{
  "entries": [ ... ],
  "daily_summaries": [
    { "day": "2026-08-12", "total_calories": 2417, "entry_count": 6,
      "limit": 2100, "over_limit": true }
  ],
  "daily_calorie_limit": 2100
}
```

Calories from `/api/foods/search` are always per 100 g or ml.

## Validation

Food names get their whitespace collapsed and can't be blank or over 100
characters. Calories must be between 1 and 20000. The date can't be in the
future, with five minutes of slack for clock skew between browser and server. A
PATCH with an empty body, or with only unknown fields, is a 422 rather than a
silent no-op.

Errors come back flattened so the frontend can attach them to the right input:

```json
{
  "detail": "Validation failed",
  "errors": [{ "field": "calories", "message": "Input should be greater than 0" }]
}
```

There are CHECK constraints on the tables as well, so bad data can't get in
through `psql` either.

## Decisions worth explaining

**Sync SQLAlchemy, not async.** FastAPI runs sync endpoints on a threadpool. At
this size, plain `Session` code is easier to follow than `await` on every call,
and there's no throughput problem to solve.

**No migration tool.** Two tables and a disposable database, so `create_all()`
covers it and `make db-reset` starts over. Alembic is the first thing I'd add
once there's data worth keeping.

**Timezones.** Entries are stored in UTC, but "which day did I go over" is a
local question. Days are grouped after converting to `APP_TIMEZONE`, so a 7:20pm
dinner stored as `02:20Z` counts toward the right day. Daylight saving is
handled by `ZoneInfo`, so filtering the fall-back day covers 25 hours.

**FDC result ordering.** FDC sorts by text relevance, which floats branded
products to the top. Searching "banana" returns branded banana chips at about
330 kcal ahead of "Bananas, raw" at 89, so autofilling the first hit would record
the wrong number. Results are re-ranked to put the generic datasets first, then
deduplicated. Calories are read only from `foodNutrients`, which is per 100 g;
the `labelNutrients` block that branded items carry is per serving, and mixing
the two would put 62 kcal/100 ml next to 150 kcal/serving with nothing to tell
them apart.

## Layout

```
app/
├── main.py         app setup, CORS, validation error handler
├── config.py       reads .env
├── database.py     engine, session, init_db()
├── models.py       users and food_entries
├── schemas.py      request/response models, validation rules
├── auth.py         bearer token lookup, admin guard
├── seed.py         demo users and two weeks of entries
├── set_token.py    rotate a token without touching data
├── routers/        the HTTP layer
└── services/       queries, daily totals, FDC client
```

## If something looks broken

**Red imports in the IDE.** Point the interpreter at `backend/.venv/bin/python`.
`.venv` is hidden in the macOS file dialog, so paste the path or press
Cmd-Shift-period.

**ModuleNotFoundError in a terminal.** The venv isn't active. Either
`source .venv/bin/activate`, use `uv run`, or just use `make`, which calls the
venv's Python by full path.

**Changes to `.env` doing nothing.** Restart the server.

**Autocomplete returning nothing.** Probably the DEMO_KEY rate limit. Look for
`"source": "unavailable"` in the response.

**Port 55432 in use.** Change it in `docker-compose.yml` and `DATABASE_URL`.
