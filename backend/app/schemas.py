"""Request and response shapes for the API."""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator

from app.upi import is_valid_upi_id

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
# ₹1,00,00,000 (1 crore) per expense is plenty for a group-expense app.
Paise = Annotated[int, Field(gt=0, le=10_000_000_00)]


class _Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------
class SignupIn(BaseModel):
    email: EmailStr
    name: Name
    # bcrypt only uses the first 72 bytes, so cap it.
    password: Annotated[str, Field(min_length=8, max_length=72)]


class LoginIn(BaseModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=72)]


class UserOut(_Out):
    id: int
    email: str
    name: str
    upi_id: str | None


class ProfileUpdate(BaseModel):
    name: Name | None = None
    # Send "" to remove your UPI ID.
    upi_id: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None

    @field_validator("upi_id")
    @classmethod
    def _check_upi(cls, v: str | None) -> str | None:
        if v and not is_valid_upi_id(v):
            raise ValueError("That doesn't look like a UPI ID (it should look like name@bank).")
        return v


# ---------- groups ----------
class MemberOut(BaseModel):
    """What group members can see about each other: no emails, only what's needed to pay."""

    id: int
    name: str
    upi_id: str | None


class GroupCreate(BaseModel):
    name: Name


class GroupSummary(BaseModel):
    id: int
    name: str
    member_count: int
    my_balance_paise: int


class GroupDetail(BaseModel):
    id: int
    name: str
    invite_code: str
    created_by: int
    members: list[MemberOut]


class InvitePreview(BaseModel):
    group_id: int
    group_name: str
    member_count: int
    already_member: bool


# ---------- expenses ----------
class ExpenseCreate(BaseModel):
    description: Name
    amount_paise: Paise
    paid_by: int
    split_type: Literal["equal", "exact", "percent", "shares"] = "equal"
    participants: Annotated[list[int], Field(min_length=1, max_length=50)]
    # exact: paise per person; percent: basis points (1% = 100); shares: integer weights.
    values: dict[int, int] | None = None


class SplitOut(_Out):
    user_id: int
    share_paise: int


class ExpenseOut(_Out):
    id: int
    description: str
    amount_paise: int
    paid_by: int
    split_type: str
    created_by: int
    created_at: datetime
    splits: list[SplitOut]


# ---------- balances & settlements ----------
class BalanceOut(BaseModel):
    user_id: int
    net_paise: int


class SuggestionOut(BaseModel):
    from_user_id: int
    to_user_id: int
    amount_paise: int
    # None when the person being paid hasn't added a UPI ID yet.
    upi_link: str | None


class SettlementCreate(BaseModel):
    to_user_id: int
    amount_paise: Paise


class SettlementOut(_Out):
    id: int
    group_id: int
    from_user_id: int
    to_user_id: int
    amount_paise: int
    status: str
    created_at: datetime
    resolved_at: datetime | None


class BalancesOut(BaseModel):
    balances: list[BalanceOut]
    suggestions: list[SuggestionOut]
    pending: list[SettlementOut]


class ActivityOut(_Out):
    id: int
    actor_id: int
    message: str
    created_at: datetime
