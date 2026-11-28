"""Load demo data: a 'Goa Trip' group with four people and three expenses.

All people here are fictional and use reserved example.com addresses.

Usage:
    DEMO_PASSWORD=... python seed.py      # use your own demo password
    python seed.py                        # generates one and prints it once
"""

import os
import secrets

from sqlalchemy import select

from app import models  # noqa: F401
from app.db import Base, SessionLocal, engine
from app.models import Expense, ExpenseSplit, Group, GroupMember, User
from app.money import compute_shares, format_inr
from app.security import hash_password
from app.services import log_activity

PEOPLE = [
    ("Riya", "riya@example.com", "riya.demo@okaxis"),
    ("Arjun", "arjun@example.com", "arjun.demo@oksbi"),
    ("Meena", "meena@example.com", None),
    ("Karthik", "karthik@example.com", "karthik.demo@ybl"),
]


def main() -> None:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.scalar(select(User).where(User.email == PEOPLE[0][1])):
            print("Demo data already exists; nothing to do.")
            return

        password = os.environ.get("DEMO_PASSWORD") or secrets.token_urlsafe(9)
        hashed = hash_password(password)
        users = [User(name=n, email=e, upi_id=u, password_hash=hashed) for n, e, u in PEOPLE]
        db.add_all(users)
        db.flush()
        riya, arjun, meena, karthik = users

        group = Group(name="Goa Trip", invite_code=secrets.token_urlsafe(9), created_by=riya.id)
        group.memberships = [GroupMember(user_id=u.id) for u in users]
        db.add(group)
        db.flush()
        log_activity(db, group.id, riya.id, "Riya created the group")

        everyone = [u.id for u in users]
        for payer, desc, amount, parts in [
            (riya, "Hotel (2 nights)", 800_000, everyone),
            (arjun, "Seafood dinner", 240_000, everyone),
            (meena, "Airport cab", 120_000, [meena.id, karthik.id]),
        ]:
            shares = compute_shares(amount, "equal", parts)
            db.add(Expense(
                group_id=group.id, paid_by=payer.id, description=desc, amount_paise=amount,
                split_type="equal", created_by=payer.id,
                splits=[ExpenseSplit(user_id=u, share_paise=s) for u, s in shares.items()],
            ))
            log_activity(db, group.id, payer.id, f"{payer.name} added “{desc}” ({format_inr(amount)})")
        db.commit()

    print("Demo data loaded. Log in as any of:", ", ".join(e for _, e, _ in PEOPLE))
    if not os.environ.get("DEMO_PASSWORD"):
        print(f"Demo password (shown once, not saved anywhere): {password}")


if __name__ == "__main__":
    main()
