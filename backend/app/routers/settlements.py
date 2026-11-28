from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Group, Settlement, User
from app.money import format_inr, settle_up
from app.schemas import BalanceOut, BalancesOut, SettlementCreate, SettlementOut, SuggestionOut
from app.security import get_current_user, get_member_group
from app.services import group_balances, log_activity, member_ids
from app.upi import upi_pay_link

router = APIRouter(prefix="/api", tags=["settlements"])


@router.get("/groups/{group_id}/balances", response_model=BalancesOut)
def get_balances(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> BalancesOut:
    group = get_member_group(group_id, user, db)
    balances = group_balances(db, group)
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(balances.keys())))}

    suggestions = []
    for p in settle_up(balances):
        payee = users[p.to_user_id]
        link = (
            upi_pay_link(payee.upi_id, payee.name, p.amount_paise, f"{group.name} - SplitPay")
            if payee.upi_id
            else None
        )
        suggestions.append(SuggestionOut(**p.__dict__, upi_link=link))

    pending = db.scalars(
        select(Settlement)
        .where(Settlement.group_id == group.id, Settlement.status == "pending")
        .order_by(Settlement.created_at.desc())
    ).all()
    return BalancesOut(
        balances=[BalanceOut(user_id=u, net_paise=b) for u, b in balances.items()],
        suggestions=suggestions,
        pending=[SettlementOut.model_validate(s) for s in pending],
    )


@router.post("/groups/{group_id}/settlements", response_model=SettlementOut, status_code=201)
def record_payment(
    group_id: int, body: SettlementCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Settlement:
    """The payer marks a payment as made. It counts at once and the receiver confirms or rejects it."""
    group = get_member_group(group_id, user, db)
    if body.to_user_id == user.id:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "You can't pay yourself.")
    if body.to_user_id not in member_ids(db, group.id):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "That person isn't in this group.")
    settlement = Settlement(
        group_id=group.id, from_user_id=user.id, to_user_id=body.to_user_id, amount_paise=body.amount_paise
    )
    db.add(settlement)
    payee = db.get(User, body.to_user_id)
    log_activity(db, group.id, user.id, f"{user.name} paid {payee.name} {format_inr(body.amount_paise)}")
    db.commit()
    db.refresh(settlement)
    return settlement


def _pending_settlement(db: Session, settlement_id: int, user: User) -> tuple[Settlement, Group]:
    settlement = db.get(Settlement, settlement_id)
    if settlement is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found.")
    group = get_member_group(settlement.group_id, user, db)  # 404 for outsiders
    if settlement.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, f"This payment is already {settlement.status}.")
    return settlement, group


def _resolve(db: Session, settlement_id: int, user: User, new_status: str, must_be: str) -> Settlement:
    settlement, group = _pending_settlement(db, settlement_id, user)
    allowed = settlement.to_user_id if must_be == "receiver" else settlement.from_user_id
    if user.id != allowed:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Only the {must_be} can do this.")
    settlement.status = new_status
    settlement.resolved_at = datetime.now(UTC)
    other = db.get(User, settlement.from_user_id if must_be == "receiver" else settlement.to_user_id)
    verb = {"confirmed": "confirmed", "rejected": "said they didn't receive", "cancelled": "cancelled"}[new_status]
    log_activity(
        db, group.id, user.id,
        f"{user.name} {verb} the {format_inr(settlement.amount_paise)} payment"
        + (f" from {other.name}" if must_be == "receiver" else f" to {other.name}"),
    )
    db.commit()
    db.refresh(settlement)
    return settlement


@router.post("/settlements/{settlement_id}/confirm", response_model=SettlementOut)
def confirm_payment(settlement_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Settlement:
    return _resolve(db, settlement_id, user, "confirmed", must_be="receiver")


@router.post("/settlements/{settlement_id}/reject", response_model=SettlementOut)
def reject_payment(settlement_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Settlement:
    return _resolve(db, settlement_id, user, "rejected", must_be="receiver")


@router.post("/settlements/{settlement_id}/cancel", response_model=SettlementOut)
def cancel_payment(settlement_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Settlement:
    return _resolve(db, settlement_id, user, "cancelled", must_be="payer")
