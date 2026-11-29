from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from backend.app.database import get_db
from backend.app.config import settings
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember, RoomInvite, Category, RoomRole
from backend.app.models.activity import ActivityEvent
from backend.app.schemas.room import (
    RoomCreate, RoomResponse, RoomMemberResponse, RoomInviteResponse,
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

@router.get("/rooms", response_model=List[RoomResponse])
async def list_my_rooms(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(Room, RoomMember.role)
        .join(RoomMember, RoomMember.room_id == Room.id)
        .where(RoomMember.user_id == user.id)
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

    code = generate_invite_code()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.INVITE_EXPIRE_HOURS)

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
        invite_url=f"/join/{invite.invite_code}"
    )

@router.get("/invites/{invite_code}", response_model=InviteDetailsResponse)
async def check_invite(
    invite_code: str,
    db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(RoomInvite, Room, User)
        .join(Room, Room.id == RoomInvite.room_id)
        .join(User, User.id == Room.created_by)
        .where(RoomInvite.invite_code == invite_code)
    )
    result = await db.execute(stmt)
    row = result.first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invite link not found or invalid"
        )
    invite, room, creator = row

    now = datetime.now(timezone.utc)
    exp = invite.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    is_valid = (invite.used_at is None) and (exp > now)

    return InviteDetailsResponse(
        room_name=room.name,
        inviter_name=creator.full_name,
        role=invite.role,
        expires_at=invite.expires_at,
        is_valid=is_valid
    )

@router.post("/invites/{invite_code}/join", response_model=RoomResponse)
async def join_room(
    invite_code: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = (
        select(RoomInvite, Room)
        .join(Room, Room.id == RoomInvite.room_id)
        .where(RoomInvite.invite_code == invite_code)
    )
    result = await db.execute(stmt)
    row = result.first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invite link not found or invalid"
        )
    invite, room = row

    # Check if already a member
    stmt_mem = select(RoomMember).where(
        RoomMember.room_id == room.id,
        RoomMember.user_id == user.id
    )
    already_member = (await db.execute(stmt_mem)).scalar_one_or_none()
    if already_member:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You are already a member of this Room"
        )

    # Check expiration and single-use
    now = datetime.now(timezone.utc)
    exp = invite.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if invite.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invite link has already been used"
        )
    if exp < now:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This invite link has expired"
        )

    # Check room capacity (strictly 2 people)
    stmt_count = select(func.count(RoomMember.id)).where(RoomMember.room_id == room.id)
    count = (await db.execute(stmt_count)).scalar() or 0
    if count >= 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Room is already full (maximum 2 people)"
        )

    # Add as CHECKER
    membership = RoomMember(
        room_id=room.id,
        user_id=user.id,
        role=RoomRole.CHECKER
    )
    db.add(membership)

    # Mark invite as used
    invite.used_by = user.id
    invite.used_at = now

    # Log activity
    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type="MEMBER_JOINED",
        description=f"{user.full_name} joined the Room as Checker"
    )

    await db.commit()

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
