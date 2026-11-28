"""Database-backed helpers shared by the routers."""

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Activity, Expense, Group, GroupMember, Settlement
from app.money import compute_balances

# Settlements in these states count toward balances (pending counts so nobody pays twice).
COUNTED_SETTLEMENT_STATUSES = ("pending", "confirmed")


def member_ids(db: Session, group_id: int) -> list[int]:
    return list(
        db.scalars(
            select(GroupMember.user_id).where(GroupMember.group_id == group_id).order_by(GroupMember.id)
        )
    )


def group_balances(db: Session, group: Group) -> dict[int, int]:
    expenses = db.scalars(
        select(Expense)
        .where(Expense.group_id == group.id, Expense.deleted_at.is_(None))
        .options(selectinload(Expense.splits))
    )
    settlements = db.scalars(
        select(Settlement).where(
            Settlement.group_id == group.id, Settlement.status.in_(COUNTED_SETTLEMENT_STATUSES)
        )
    )
    return compute_balances(
        ((e.paid_by, e.amount_paise, {s.user_id: s.share_paise for s in e.splits}) for e in expenses),
        ((s.from_user_id, s.to_user_id, s.amount_paise) for s in settlements),
        members=member_ids(db, group.id),
    )


def log_activity(db: Session, group_id: int, actor_id: int, message: str) -> None:
    db.add(Activity(group_id=group_id, actor_id=actor_id, message=message[:300]))
