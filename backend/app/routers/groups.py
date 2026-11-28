import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Activity, Group, GroupMember, User
from app.schemas import ActivityOut, GroupCreate, GroupDetail, GroupSummary, InvitePreview, MemberOut
from app.security import get_current_user, get_member_group
from app.services import group_balances, log_activity

router = APIRouter(prefix="/api", tags=["groups"])


def _detail(group: Group) -> GroupDetail:
    return GroupDetail(
        id=group.id,
        name=group.name,
        invite_code=group.invite_code,
        created_by=group.created_by,
        members=[MemberOut(id=m.user.id, name=m.user.name, upi_id=m.user.upi_id) for m in group.memberships],
    )


@router.get("/groups", response_model=list[GroupSummary])
def list_groups(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[GroupSummary]:
    groups = db.scalars(
        select(Group)
        .join(GroupMember, GroupMember.group_id == Group.id)
        .where(GroupMember.user_id == user.id)
        .order_by(Group.created_at.desc(), Group.id.desc())
    ).all()
    return [
        GroupSummary(
            id=g.id,
            name=g.name,
            member_count=len(g.memberships),
            my_balance_paise=group_balances(db, g).get(user.id, 0),
        )
        for g in groups
    ]


@router.post("/groups", response_model=GroupDetail, status_code=201)
def create_group(body: GroupCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> GroupDetail:
    group = Group(name=body.name, invite_code=secrets.token_urlsafe(9), created_by=user.id)
    group.memberships.append(GroupMember(user_id=user.id))
    db.add(group)
    db.flush()
    log_activity(db, group.id, user.id, f"{user.name} created the group")
    db.commit()
    db.refresh(group)
    return _detail(group)


@router.get("/groups/{group_id}", response_model=GroupDetail)
def get_group(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> GroupDetail:
    return _detail(get_member_group(group_id, user, db))


@router.get("/groups/{group_id}/activity", response_model=list[ActivityOut])
def get_activity(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[Activity]:
    group = get_member_group(group_id, user, db)
    return list(
        db.scalars(
            select(Activity)
            .where(Activity.group_id == group.id)
            .order_by(Activity.created_at.desc(), Activity.id.desc())
            .limit(100)
        )
    )


def _group_by_code(db: Session, code: str) -> Group:
    group = db.scalar(select(Group).where(Group.invite_code == code))
    if group is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "This invite link is invalid or has expired.")
    return group


@router.get("/invites/{code}", response_model=InvitePreview)
def preview_invite(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> InvitePreview:
    group = _group_by_code(db, code)
    member_ids = {m.user_id for m in group.memberships}
    return InvitePreview(
        group_id=group.id,
        group_name=group.name,
        member_count=len(member_ids),
        already_member=user.id in member_ids,
    )


@router.post("/invites/{code}/join", response_model=GroupDetail)
def join_group(code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> GroupDetail:
    group = _group_by_code(db, code)
    already = db.scalar(
        select(func.count()).select_from(GroupMember).where(
            GroupMember.group_id == group.id, GroupMember.user_id == user.id
        )
    )
    if not already:
        if len(group.memberships) >= 50:
            raise HTTPException(status.HTTP_409_CONFLICT, "This group is full (50 people max).")
        group.memberships.append(GroupMember(user_id=user.id))
        log_activity(db, group.id, user.id, f"{user.name} joined the group")
        db.commit()
        db.refresh(group)
    return _detail(group)
