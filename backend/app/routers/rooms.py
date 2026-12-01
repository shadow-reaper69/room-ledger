from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError

from backend.app.database import get_db
from backend.app.config import settings
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember, RoomInvite, Category, RoomRole
from backend.app.models.timeline import TimelineItem, TimelineItemKind
from backend.app.schemas.room import (
    RoomCreate, RoomResponse, RoomInviteResponse,
    InviteDetailsResponse, CategoryCreate, CategoryResponse
)
from backend.app.utils.security import generate_invite_code
from backend.app.routers.deps import get_current_user, get_room_and_membership, require_manager, log_activity

router = APIRouter(prefix="/api", tags=["rooms"])

DEFAULT_CATEGORIES = [
    ("Groceries", "shopping-cart"),
    ("Utilities", "zap"),
    ("Rent & Housing", "home"),
    ("Dining & Food", "utensils"),
    ("Travel & Commute", "car"),
    ("General", "tag"),
]

def _to_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)

async def _find_invite_by_code(db: AsyncSession, raw_code: str):
    code = raw_code.strip()
    stmt = (
        select(RoomInvite, Room)
        .join(Room, Room.id == RoomInvite.room_id)
        .where(RoomInvite.invite_code == code)
    )
    row = (await db.execute(stmt)).first()
    if not row and code != code.upper():
        stmt_upper = (
            select(RoomInvite, Room)
            .join(Room, Room.id == RoomInvite.room_id)
            .where(RoomInvite.invite_code == code.upper())
        )
        row = (await db.execute(stmt_upper)).first()
    return row

@router.get("/rooms", response_model=List[RoomResponse])
async def list_my_rooms(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(Room, RoomMember.role)
        .join(RoomMember, RoomMember.room_id == Room.id)
        .where(RoomMember.user_id == user.id)
        .order_by(RoomMember.joined_at.desc(), Room.created_at.desc())
        .options(
            selectinload(Room.members).selectinload(RoomMember.user),
            selectinload(Room.categories)
        )
    )
    result = await db.execute(stmt)
    rooms_data = []
    for room, role in result.all():
        resp = RoomResponse.model_validate(room)
        resp.current_user_role = role
        rooms_data.append(resp)
    return rooms_data

@router.post("/rooms", response_model=RoomResponse, status_code=status.HTTP_201_CREATED)
async def create_room(
    data: RoomCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    room = Room(
        name=data.name.strip(),
        currency="INR",
        opening_balance_paise=data.opening_balance_paise,
        created_by=user.id
    )
    db.add(room)
    await db.flush()

    # Creator is always the MANAGER
    membership = RoomMember(
        room_id=room.id,
        user_id=user.id,
        role=RoomRole.MANAGER
    )
    db.add(membership)

    # Seed default categories
    for cat_name, icon in DEFAULT_CATEGORIES:
        category = Category(
            room_id=room.id,
            name=cat_name,
            icon=icon
        )
        db.add(category)

    # Log activity event
    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type="ROOM_CREATED",
        description=f"{user.full_name} created the room '{room.name}'"
    )

    await db.commit()

    # Reload with relationships
    stmt = (
        select(Room)
        .where(Room.id == room.id)
        .options(
            selectinload(Room.members).selectinload(RoomMember.user),
            selectinload(Room.categories)
        )
    )
    reloaded = (await db.execute(stmt)).scalar_one()
    resp = RoomResponse.model_validate(reloaded)
    resp.current_user_role = RoomRole.MANAGER
    return resp

@router.get("/rooms/{room_id}", response_model=RoomResponse)
async def get_room(
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    stmt = (
        select(Room)
        .where(Room.id == room.id)
        .options(
            selectinload(Room.members).selectinload(RoomMember.user),
            selectinload(Room.categories)
        )
    )
    reloaded = (await db.execute(stmt)).scalar_one()
    resp = RoomResponse.model_validate(reloaded)
    resp.current_user_role = member.role
    return resp

@router.post("/rooms/{room_id}/invites", response_model=RoomInviteResponse)
async def create_room_invite(
    regenerate: bool = Query(default=False),
    room_and_member = Depends(require_manager),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    # Check member count: Room is strictly for 2 people
    stmt_count = select(func.count(RoomMember.id)).where(RoomMember.room_id == room.id)
    count = (await db.execute(stmt_count)).scalar() or 0
    if count >= 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Room is already full (maximum 2 people)."
        )

    now = datetime.now(timezone.utc)

    # Fetch any existing unused, unrevoked invites for this room
    stmt_existing = (
        select(RoomInvite)
        .where(
            RoomInvite.room_id == room.id,
            RoomInvite.used_at == None,
            RoomInvite.revoked_at == None,
        )
        .order_by(RoomInvite.created_at.desc())
    )
    existing_invites = (await db.execute(stmt_existing)).scalars().all()

    if not regenerate:
        for inv in existing_invites:
            if _to_utc(inv.expires_at) > now:
                return RoomInviteResponse(
                    id=inv.id,
                    room_id=inv.room_id,
                    invite_code=inv.invite_code,
                    role=inv.role,
                    expires_at=inv.expires_at,
                    is_expired=False,
                    used_at=None,
                    revoked_at=None,
                    invite_url=f"/join/{inv.invite_code}"
                )

    # Revoke any prior active invites before issuing a new one
    for inv in existing_invites:
        inv.revoked_at = now

    code = generate_invite_code()
    expires_at = now + timedelta(hours=settings.INVITE_EXPIRE_HOURS)

    invite = RoomInvite(
        room_id=room.id,
        invite_code=code,
        role=RoomRole.CHECKER,
        expires_at=expires_at
    )
    db.add(invite)
    await db.commit()
    await db.refresh(invite)

    return RoomInviteResponse(
        id=invite.id,
        room_id=invite.room_id,
        invite_code=invite.invite_code,
        role=invite.role,
        expires_at=invite.expires_at,
        is_expired=False,
        used_at=None,
        revoked_at=None,
        invite_url=f"/join/{invite.invite_code}"
    )

@router.get("/invites/{invite_code}", response_model=InviteDetailsResponse)
async def check_invite(
    invite_code: str,
    db: AsyncSession = Depends(get_db)
):
    row = await _find_invite_by_code(db, invite_code)
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invite link not found or invalid"
        )
    invite, room = row

    creator_name = "Room Manager"
    if room.created_by:
        creator = (await db.execute(select(User).where(User.id == room.created_by))).scalar_one_or_none()
        if creator:
            creator_name = creator.full_name

    now = datetime.now(timezone.utc)
    exp = _to_utc(invite.expires_at)

    stmt_count = select(func.count(RoomMember.id)).where(RoomMember.room_id == room.id)
    count = (await db.execute(stmt_count)).scalar() or 0

    inv_status = "VALID"
    reason: Optional[str] = None
    if invite.revoked_at is not None:
        inv_status = "REVOKED"
        reason = "This invite link was replaced by a newer invite."
    elif invite.used_at is not None:
        inv_status = "USED"
        reason = "This invite link has already been used."
    elif exp <= now:
        inv_status = "EXPIRED"
        reason = "This invite link has expired."
    elif count >= 2:
        inv_status = "FULL"
        reason = "This Room already has 2 members and is full."
    elif invite.role != RoomRole.CHECKER:
        inv_status = "WRONG_STATE"
        reason = "This invite is not in a joinable state."

    return InviteDetailsResponse(
        room_name=room.name,
        inviter_name=creator_name,
        role=invite.role,
        expires_at=invite.expires_at,
        is_valid=(inv_status == "VALID"),
        status=inv_status,
        reason=reason,
    )

@router.post("/invites/{invite_code}/join", response_model=RoomResponse)
async def join_room(
    invite_code: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    row = await _find_invite_by_code(db, invite_code)
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invite link not found or invalid"
        )
    invite, _ = row

    # Lock the Room row (Postgres FOR UPDATE; serialized transaction on SQLite + unique role constraint)
    stmt_room_lock = select(Room).where(Room.id == invite.room_id).with_for_update()
    room = (await db.execute(stmt_room_lock)).scalar_one_or_none()
    if not room:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Room no longer exists"
        )

    # Distinct state errors: wrong-state (revoked), used, expired, already-member, full
    now = datetime.now(timezone.utc)
    exp = _to_utc(invite.expires_at)

    if invite.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invite link has been revoked."
        )
    if invite.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invite link has already been used."
        )
    if exp <= now:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invite link has expired."
        )
    if invite.role != RoomRole.CHECKER:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This invite is in an invalid state."
        )

    # Check if already a member
    stmt_mem = select(RoomMember).where(
        RoomMember.room_id == room.id,
        RoomMember.user_id == user.id
    )
    already_member = (await db.execute(stmt_mem)).scalar_one_or_none()
    if already_member:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You are already a member of this Room."
        )

    # Check room capacity (strictly 2 people, and no existing CHECKER)
    stmt_members = select(RoomMember).where(RoomMember.room_id == room.id)
    members = (await db.execute(stmt_members)).scalars().all()
    if len(members) >= 2 or any(m.role == RoomRole.CHECKER for m in members):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Room is already full (maximum 2 people)."
        )

    # Add as CHECKER guarded by uq_room_role / uq_room_user DB constraints
    membership = RoomMember(
        room_id=room.id,
        user_id=user.id,
        role=RoomRole.CHECKER
    )
    db.add(membership)

    # Mark invite as used
    invite.used_by = user.id
    invite.used_at = now

    # System line in timeline: "{name} joined"
    sys_item = TimelineItem(
        room_id=room.id,
        kind=TimelineItemKind.SYSTEM,
        sender_id=user.id,
        body=f"{user.full_name} joined",
        delivered_at=now,
    )
    db.add(sys_item)

    # Log activity
    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type="MEMBER_JOINED",
        description=f"{user.full_name} joined the Room as Checker"
    )

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This Room is already full (maximum 2 people)."
        )

    # Broadcast real-time update so Manager sees friend join immediately
    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "MEMBER_JOINED",
        "user_id": user.id,
        "full_name": user.full_name,
        "item_id": sys_item.id,
    })

    # Return full room info
    stmt_reload = (
        select(Room)
        .where(Room.id == room.id)
        .options(
            selectinload(Room.members).selectinload(RoomMember.user),
            selectinload(Room.categories)
        )
    )
    reloaded = (await db.execute(stmt_reload)).scalar_one()
    resp = RoomResponse.model_validate(reloaded)
    resp.current_user_role = RoomRole.CHECKER
    return resp

@router.post("/rooms/{room_id}/categories", response_model=CategoryResponse)
async def create_category(
    data: CategoryCreate,
    room_and_member = Depends(require_manager),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    category = Category(
        room_id=room.id,
        name=data.name.strip(),
        icon=data.icon.strip()
    )
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return category
