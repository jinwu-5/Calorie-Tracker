# Calorie Tracker

A small calorie tracking app. You log what you ate and it warns you on days you
go over your limit. Admins can see and manage everyone's entries and get a
weekly report.

Built as a take-home assignment.

## Where it's at

The backend is done, with tests: entries, date filtering, daily limits, food
autocomplete against the USDA database, admin management of everyone's entries,
and the weekly report. The React frontend is still to come.

## Stack

Python and FastAPI on the backend with PostgreSQL, authenticated with per-user
bearer tokens. React, TypeScript and Material UI on the frontend. Postgres runs
in Docker, the apps run locally.

## Getting it running

You need Docker, [uv](https://docs.astral.sh/uv/), and Node 20. Python 3.12 gets
installed by uv.

```bash
make install-backend   # venv, dependencies, .env
make db-up             # Postgres in Docker on port 55432
make seed              # tables, three users, two weeks of entries
make backend           # http://localhost:8000
```

Swagger docs at http://localhost:8000/docs. Click Authorize, paste
`user-token-alice`, and you can hit every endpoint from the browser.

Or from a terminal:

```bash
curl -H "Authorization: Bearer user-token-alice" localhost:8000/api/entries
```

`make test-backend` runs the tests, which need the database container up.
`make help` lists everything else.

## Logging in

There's no login screen, which the assignment allows. Three users are seeded,
each with a fixed bearer token:

| Token | Who | Role | Daily limit |
| --- | --- | --- | --- |
| `user-token-alice` | Alice Johnson | user | 2100 |
| `user-token-bob` | Bob Martinez | user | 2500 |
| `admin-token-root` | Rita Admin | admin | 2100 |

Alice goes over her limit on about half her days, including today, so the
warning shows up straight away. Bob has a different limit to demonstrate the
per-user override.

Changing a token takes one command and doesn't disturb any data:

```bash
make set-token email=alice@example.com token=something-else
make tokens
```

## Layout

```
backend/     FastAPI app, see backend/README.md
frontend/    React app (not built yet)
Makefile     every command you need
docker-compose.yml
```

The backend README has the endpoint list, the configuration options, and notes
on the decisions that aren't obvious from reading the code.

## Notes

**Get your own FDC key** before demoing. The autocomplete uses the USDA
FoodData Central API, and the shared `DEMO_KEY` is rate limited enough that it
will stop working partway through. Free signup at
https://fdc.nal.usda.gov/api-key-signup.html, then put it in `backend/.env`. If
the lookup fails the form still works, you just type the calories yourself.

**Postgres is on 55432**, not the usual 5432, because both that and 5433 were
already taken on the machine this was built on.
