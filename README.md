# Calorie Tracker

A small calorie tracking app. You log what you ate and it warns you on days you
go over your limit. Admins can see and manage everyone's entries and get a
weekly report.

Built as a take-home assignment.

## Stack

Python and FastAPI on the backend with PostgreSQL, authenticated with per-user
bearer tokens. React, TypeScript and Material UI on the frontend. Postgres runs
in Docker, the apps run locally.

## Getting it running

You need Docker, [uv](https://docs.astral.sh/uv/), and Node 22. Python 3.12 gets
installed by uv.

```bash
make install           # backend venv and frontend packages
make db-up             # Postgres in Docker on port 55432
make seed              # tables, three users, two weeks of entries
```

Then two terminals:

```bash
make backend           # http://localhost:8000
make frontend          # http://localhost:5173
```

Open http://localhost:5173 and sign in with one of the tokens below, or click a
demo account. Once you're in, the dropdown in the top right switches accounts.

The API is browsable at http://localhost:8000/docs. Click Authorize, paste
`user-token-alice`, and you can call every endpoint from the page. Or from a
terminal:

```bash
curl -H "Authorization: Bearer user-token-alice" localhost:8000/api/entries
```

`make test` runs both suites, `make help` lists everything else.

Sample entries are generated relative to the day you seed, so run `make seed`
again if it has been sitting for a day or two. Otherwise the newest entries show
up under "Yesterday" and today looks empty.

## Logging in

The assignment allows predefined tokens, so there's no signup and no password.
The token is the credential: paste one on the sign-in screen. Three users are
seeded, each with a fixed bearer token:

| Token | Who | Role | Daily limit |
| --- | --- | --- | --- |
| `user-token-alice` | Alice Johnson | user | 2100 |
| `user-token-bob` | Bob Martinez | user | 2500 |
| `admin-token-root` | Rita Admin | admin | 2100 |

Alice goes over her limit on several days, so the warning shows up straight
away. Bob has a different limit to demonstrate the per-user override.

Changing a token takes one command and doesn't disturb any data:

```bash
make set-token email=alice@example.com token=something-else
make tokens
```

The old token stops working on the next request, no restart needed.

The account dropdown in the app swaps between these tokens. It signs you in as a
different person rather than giving the current one more access: what a user can
reach is decided by their token on the server, not by the UI. Hiding the admin
tabs from a regular user is only cosmetic, and the API says so:

```bash
curl -i -H "Authorization: Bearer user-token-alice" localhost:8000/api/admin/report
# HTTP/1.1 403 Forbidden
# {"detail":"Administrator privileges required"}

curl -i -H "Authorization: Bearer admin-token-root" localhost:8000/api/admin/report
# HTTP/1.1 200 OK
```

## Tests

```bash
make test            # both suites
make test-backend    # 103 pytest tests, needs the database container
make test-frontend   # 56 vitest tests
```

The backend tests run against a real PostgreSQL database rather than SQLite, so
they exercise `timestamptz`, native enums and the CHECK constraints. The
frontend tests use Vitest and Testing Library with `fetch` stubbed. Neither
suite touches the USDA API.

Both suites were checked by mutation: deliberately breaking the calorie limit
comparison, the ownership check, the admin guard, the date filter and the
validation rules each causes failures.

## Layout

```
backend/     FastAPI app, see backend/README.md for the API and design notes
frontend/    React app
Makefile     every command you need
docker-compose.yml
```

## Notes

**Get your own FDC key** before demoing. The autocomplete uses the USDA
FoodData Central API, and the shared `DEMO_KEY` allows only 10 requests an hour,
which one demo will exhaust. Free signup at
https://fdc.nal.usda.gov/api-key-signup.html, then put it in `backend/.env` and
restart the backend. If the lookup fails the form still works, you just type the
calories yourself.

**Postgres is on 55432**, not the usual 5432, because both that and 5433 were
already taken on the machine this was built on.

**Node 22** is required by Vite. `frontend/.nvmrc` pins it, and the Makefile runs
`nvm use` for you, so `make frontend` works even if your shell defaults to an
older version.
