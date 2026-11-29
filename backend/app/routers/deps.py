from fastapi import Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional, Tuple
from backend.app.database import get_db
from backend.app.config import settings
from backend.app.utils.security import decode_access_token
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember, RoomRole
from backend.app.models.activity import ActivityEvent, Notification

async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db)
) -> User:
    token: Optional[str] = request.cookies.get(settings.COOKIE_NAME)
    
    # Also support Authorization header for CLI / testing
    if not token and "Authorization" in request.headers:
        auth_header = request.headers["Authorization"]
        if auth_header.startswith("Bearer "):
            token = auth_header.split(" ")[1]

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required"
        )

    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session"
        )

    user_id = payload["sub"]
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found"
        )

    return user

async def get_room_and_membership(
    room_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
) -> Tuple[Room, RoomMember]:
    # Strictly scoped by Room and Member
    stmt = (
        select(Room, RoomMember)
        .join(RoomMember, RoomMember.room_id == Room.id)
        .where(Room.id == room_id, RoomMember.user_id == user.id)
    )
    result = await db.execute(stmt)
    row = result.first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Room not found or you are not a member of this room"
        )
    return row[0], row[1]

async def require_manager(
    room_and_member: Tuple[Room, RoomMember] = Depends(get_room_and_membership)
) -> Tuple[Room, RoomMember]:
    room, member = room_and_member
    if member.role != RoomRole.MANAGER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the Room Manager can perform this action"
        )
    return room, member

async def log_activity(
    db: AsyncSession,
    room_id: str,
    actor_id: Optional[str],
    event_type: str,
    description: str,
    entry_id: Optional[str] = None
) -> ActivityEvent:
    event = ActivityEvent(
        room_id=room_id,
        actor_id=actor_id,
        event_type=event_type,
        description=description,
        entry_id=entry_id
    )
    db.add(event)
    return event

async def create_notification(
    db: AsyncSession,
    room_id: str,
    recipient_id: str,
    title: str,
    body: str,
    entry_id: Optional[str] = None
) -> Notification:
    notif = Notification(
        room_id=room_id,
        recipient_id=recipient_id,
        title=title,
        body=body,
        entry_id=entry_id
    )
    db.add(notif)
    return notif
