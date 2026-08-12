"""Change a user's API token without touching their data.

`make seed` also rewrites tokens, but it rebuilds every food entry as it goes,
which would discard anything created during a demo.

    python -m app.set_token alice@example.com my-new-token
    python -m app.set_token alice@example.com          # generates one
    python -m app.set_token --list
"""

import argparse
import secrets
import sys

from app.database import SessionLocal
from app.models import User


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("email", nargs="?", help="Email of the user to update")
    parser.add_argument("token", nargs="?", help="New token. Omit to generate one.")
    parser.add_argument("--list", action="store_true", help="Show all users and their tokens")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        if args.list or not args.email:
            print(f"{'EMAIL':<22} {'ROLE':<6} TOKEN")
            for user in db.query(User).order_by(User.id).all():
                print(f"{user.email:<22} {user.role.value:<6} {user.api_token}")
            return 0

        user = db.query(User).filter(User.email == args.email).first()
        if user is None:
            print(f"No user with email {args.email!r}.", file=sys.stderr)
            print("Known emails:", file=sys.stderr)
            for known in db.query(User).order_by(User.id).all():
                print(f"  {known.email}", file=sys.stderr)
            return 1

        if args.token is None:
            new_token = secrets.token_urlsafe(32)
        else:
            # auth.py strips the incoming token, so a blank or padded value
            # here would lock the user out with no way to authenticate.
            new_token = args.token.strip()
            if not new_token:
                print("Token must not be blank.", file=sys.stderr)
                return 1

        # api_token is unique; a clearer message than an IntegrityError.
        clash = db.query(User).filter(User.api_token == new_token, User.id != user.id).first()
        if clash is not None:
            print(f"That token already belongs to {clash.email}.", file=sys.stderr)
            return 1

        old_token = user.api_token
        user.api_token = new_token
        db.commit()

        print(f"Updated {user.email}")
        print(f"  old: {old_token}")
        print(f"  new: {new_token}")
        print("\nThe old token stops working immediately; no restart needed.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
