from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.models import Expense, ExpenseSplit, User
from app.money import SplitError, compute_shares, format_inr
from app.schemas import ExpenseCreate, ExpenseOut
from app.security import get_current_user, get_member_group
from app.services import log_activity, member_ids

router = APIRouter(prefix="/api/groups/{group_id}/expenses", tags=["expenses"])


@router.get("", response_model=list[ExpenseOut])
def list_expenses(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[Expense]:
    group = get_member_group(group_id, user, db)
    return list(
        db.scalars(
            select(Expense)
            .where(Expense.group_id == group.id, Expense.deleted_at.is_(None))
            .options(selectinload(Expense.splits))
            .order_by(Expense.created_at.desc(), Expense.id.desc())
            .limit(200)
        )
    )


@router.post("", response_model=ExpenseOut, status_code=201)
def add_expense(
    group_id: int, body: ExpenseCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Expense:
    group = get_member_group(group_id, user, db)
    members = set(member_ids(db, group.id))
    if body.paid_by not in members or not set(body.participants) <= members:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Everyone in an expense must be in the group.")
    try:
        shares = compute_shares(body.amount_paise, body.split_type, body.participants, body.values)
    except SplitError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from None

    expense = Expense(
        group_id=group.id,
        paid_by=body.paid_by,
        description=body.description,
        amount_paise=body.amount_paise,
        split_type=body.split_type,
        created_by=user.id,
        splits=[ExpenseSplit(user_id=u, share_paise=s) for u, s in shares.items()],
    )
    db.add(expense)
    payer = db.get(User, body.paid_by)
    paid_by = "" if payer.id == user.id else f", paid by {payer.name}"
    log_activity(
        db, group.id, user.id,
        f"{user.name} added “{body.description}” ({format_inr(body.amount_paise)}{paid_by})",
    )
    db.commit()
    db.refresh(expense)
    return expense


@router.delete("/{expense_id}", status_code=204)
def delete_expense(
    group_id: int, expense_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    group = get_member_group(group_id, user, db)
    expense = db.get(Expense, expense_id)
    if expense is None or expense.group_id != group.id or expense.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Expense not found.")
    if user.id not in (expense.created_by, expense.paid_by):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the person who added or paid for this can delete it.")
    # Soft delete keeps the audit trail intact.
    expense.deleted_at = datetime.now(UTC)
    log_activity(
        db, group.id, user.id,
        f"{user.name} deleted “{expense.description}” ({format_inr(expense.amount_paise)})",
    )
    db.commit()
