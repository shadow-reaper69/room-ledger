from datetime import datetime, timezone
from typing import List, Optional, Dict, Tuple
from fastapi import APIRouter, Depends, HTTPException, status, WebSocket, WebSocketDisconnect, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, desc
from sqlalchemy.orm import selectinload

from backend.app.database import get_db, AsyncSessionLocal
from backend.app.config import settings
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember
from backend.app.models.entry import Entry
from backend.app.models.media import MediaFile
from backend.app.models.chat import Message, MessageRead, message_attachments
from backend.app.schemas.chat import (
    MessageCreate, MessageResponse, MessageReplySummary, EntryRefSummary
)
from backend.app.schemas.media import MediaResponse
from backend.app.utils.security import decode_access_token
from backend.app.routers.deps import get_current_user, get_room_and_membership, log_activity, create_notification
from backend.app.routers.entries import format_media_response

router = APIRouter(prefix="/api/rooms/{room_id}", tags=["chat"])

# In-memory WebSocket connection manager for active rooms
class RoomConnectionManager:
    def __init__(self):
        # map room_id -> list of (user_id, WebSocket)
        self.active_connections: Dict[str, List[Tuple[str, WebSocket]]] = {}

    async def connect(self, room_id: str, user_id: str, websocket: WebSocket):
        await websocket.accept()
        if room_id not in self.active_connections:
            self.active_connections[room_id] = []
        self.active_connections[room_id].append((user_id, websocket))

    def disconnect(self, room_id: str, websocket: WebSocket):
        if room_id in self.active_connections:
            self.active_connections[room_id] = [
                conn for conn in self.active_connections[room_id] if conn[1] != websocket
            ]
            if not self.active_connections[room_id]:
                del self.active_connections[room_id]

    async def broadcast(self, room_id: str, message: dict):
        if room_id in self.active_connections:
            for _, ws in list(self.active_connections[room_id]):
                try:
                    await ws.send_json(message)
                except Exception:
                    pass

manager = RoomConnectionManager()

def serialize_message(m: Message) -> MessageResponse:
    reply_summary = None
    if m.reply_to:
        sender_name = m.reply_to.sender.full_name if m.reply_to.sender else "Friend"
        reply_summary = MessageReplySummary(
            id=m.reply_to.id,
            sender_name=sender_name,
            message_text=m.reply_to.message_text
        )

    entry_summary = None
    if m.entry_ref:
        entry_summary = EntryRefSummary(
            id=m.entry_ref.id,
            description=m.entry_ref.description,
            amount_paise=m.entry_ref.amount_paise,
            entry_type=m.entry_ref.entry_type.value,
            status=m.entry_ref.status.value
        )

    return MessageResponse(
        id=m.id,
        room_id=m.room_id,
        sender_id=m.sender_id,
        message_text=m.message_text,
        reply_to_id=m.reply_to_id,
        entry_ref_id=m.entry_ref_id,
        created_at=m.created_at,
        sender=m.sender,
        attachments=[format_media_response(a) for a in m.attachments],
        reply_to=reply_summary,
        entry_ref=entry_summary
    )

@router.get("/messages", response_model=List[MessageResponse])
async def list_messages(
    limit: int = 100,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = (
        select(Message)
        .where(Message.room_id == room.id)
        .options(
            selectinload(Message.sender),
            selectinload(Message.attachments),
            selectinload(Message.reply_to).selectinload(Message.sender),
            selectinload(Message.entry_ref)
        )
        .order_by(Message.created_at.asc())
        .limit(limit)
    )
    result = await db.execute(stmt)
    messages = result.scalars().all()
    return [serialize_message(m) for m in messages]

@router.post("/messages", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def send_message(
    data: MessageCreate,
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    if not data.message_text and not data.attachment_ids and not data.entry_ref_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot send an empty message"
        )

    msg = Message(
        room_id=room.id,
        sender_id=user.id,
        message_text=data.message_text.strip() if data.message_text else None,
        reply_to_id=data.reply_to_id,
        entry_ref_id=data.entry_ref_id
    )
    db.add(msg)
    await db.flush()

    if data.attachment_ids:
        stmt_media = select(MediaFile).where(
            MediaFile.id.in_(data.attachment_ids),
            MediaFile.room_id == room.id
        )
        attachments = (await db.execute(stmt_media)).scalars().all()
        msg.attachments = list(attachments)

    await db.commit()

    # Reload message with relationships
    stmt_reload = (
        select(Message)
        .where(Message.id == msg.id)
        .options(
            selectinload(Message.sender),
            selectinload(Message.attachments),
            selectinload(Message.reply_to).selectinload(Message.sender),
            selectinload(Message.entry_ref)
        )
    )
    reloaded = (await db.execute(stmt_reload)).scalar_one()
    resp = serialize_message(reloaded)

    # Broadcast to room over WebSocket
    await manager.broadcast(room.id, {
        "type": "NEW_MESSAGE",
        "message": resp.model_dump(mode="json")
    })

    return resp

# WebSocket router endpoint
ws_router = APIRouter(tags=["chat_ws"])

@ws_router.websocket("/ws/rooms/{room_id}")
async def websocket_chat(websocket: WebSocket, room_id: str):
    token = websocket.cookies.get(settings.COOKIE_NAME)
    if not token:
        # Check query string
        token = websocket.query_params.get("token")

    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    payload = decode_access_token(token)
    if not payload or "sub" not in payload:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    user_id = payload["sub"]

    # Verify room membership
    async with AsyncSessionLocal() as db:
        stmt = select(RoomMember).where(
            RoomMember.room_id == room_id,
            RoomMember.user_id == user_id
        )
        membership = (await db.execute(stmt)).scalar_one_or_none()
        if not membership:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    await manager.connect(room_id, user_id, websocket)
    try:
        while True:
            # Heartbeat & client ping
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(room_id, websocket)
