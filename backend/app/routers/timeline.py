from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, desc, asc
from sqlalchemy.orm import selectinload

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember
from backend.app.models.timeline import TimelineItem, TimelineItemKind
from backend.app.models.entry import Entry, EntryStatus, EntryCheck
from backend.app.models.media import MediaFile
from backend.app.schemas.timeline import TimelineFeedResponse, TimelineItemResponse, TimelineReplySnippet
from backend.app.schemas.entry import EntryResponse
from backend.app.routers.entries import format_media_response
from backend.app.routers.deps import get_current_user, get_room_and_membership

router = APIRouter(prefix="/api/rooms/{room_id}/timeline", tags=["timeline"])

def _timeline_load_options():
    return (
        selectinload(TimelineItem.sender),
        selectinload(TimelineItem.media_files),
        selectinload(TimelineItem.reply_to).selectinload(TimelineItem.sender),
        selectinload(TimelineItem.reply_to).selectinload(TimelineItem.ref_entry),
        selectinload(TimelineItem.ref_entry).selectinload(Entry.category),
        selectinload(TimelineItem.ref_entry).selectinload(Entry.creator),
        selectinload(TimelineItem.ref_entry).selectinload(Entry.receipts),
        selectinload(TimelineItem.ref_entry).selectinload(Entry.versions),
        selectinload(TimelineItem.ref_entry).selectinload(Entry.checks).selectinload(EntryCheck.user),
    )

def serialize_timeline_item(item: TimelineItem) -> TimelineItemResponse:
    reply_snippet = None
    if item.reply_to:
        sender_name = item.reply_to.sender.full_name if item.reply_to.sender else None
        ref_desc = item.reply_to.ref_entry.description if item.reply_to.ref_entry else None
        reply_snippet = TimelineReplySnippet(
            id=item.reply_to.id,
            kind=item.reply_to.kind,
            sender_name=sender_name,
            body=item.reply_to.body,
            ref_entry_desc=ref_desc
        )

    entry_resp = None
    if item.ref_entry:
        entry_resp = EntryResponse.model_validate(item.ref_entry)
        entry_resp.receipts = [format_media_response(m) for m in item.ref_entry.receipts]
        entry_resp.versions_count = len(item.ref_entry.versions)

    return TimelineItemResponse(
        id=item.id,
        room_id=item.room_id,
        kind=item.kind,
        sender_id=item.sender_id,
        sender=item.sender,
        ref_entry_id=item.ref_entry_id,
        ref_entry=entry_resp,
        reply_to_item_id=item.reply_to_item_id,
        reply_to=reply_snippet,
        body=item.body,
        created_at=item.created_at,
        delivered_at=item.delivered_at,
        seen_at=item.seen_at,
        idempotency_key=item.idempotency_key,
        media_files=[format_media_response(m) for m in item.media_files]
    )

@router.get("", response_model=TimelineFeedResponse)
async def get_timeline_feed(
    limit: int = Query(default=40, ge=1, le=100),
    before_created_at: Optional[datetime] = None,
    before_id: Optional[str] = None,
    after_item_id: Optional[str] = None,
    after_created_at: Optional[datetime] = None,
    after_id: Optional[str] = None,
    filter_mode: Optional[str] = Query(default="ALL", alias="filter"),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    query = (
        select(TimelineItem)
        .where(TimelineItem.room_id == room.id)
        .options(*_timeline_load_options())
    )

    # Filter chips: ALL · ENTRIES · NEEDS_REPLY
    if filter_mode == "ENTRIES":
        query = query.where(TimelineItem.kind == TimelineItemKind.ENTRY)
    elif filter_mode == "NEEDS_REPLY":
        # Shows entries in QUESTION status
        query = query.join(Entry, Entry.id == TimelineItem.ref_entry_id).where(
            TimelineItem.kind == TimelineItemKind.ENTRY,
            Entry.status == EntryStatus.QUESTION
        )

    # Incremental polling for items newer than the last seen item
    if after_item_id:
        ref_row = (
            await db.execute(
                select(TimelineItem.created_at, TimelineItem.id).where(
                    TimelineItem.id == after_item_id,
                    TimelineItem.room_id == room.id
                )
            )
        ).first()
        if ref_row:
            after_created_at, after_id = ref_row[0], ref_row[1]

    if after_created_at is not None and after_id is not None:
        query = query.where(
            or_(
                TimelineItem.created_at > after_created_at,
                and_(
                    TimelineItem.created_at == after_created_at,
                    TimelineItem.id > after_id
                )
            )
        ).order_by(asc(TimelineItem.created_at), asc(TimelineItem.id)).limit(limit)
        result = await db.execute(query)
        newer_items = result.scalars().all()
        return TimelineFeedResponse(
            items=[serialize_timeline_item(it) for it in newer_items],
            has_more=False,
            next_cursor_created_at=None,
            next_cursor_id=None
        )

    # Keyset cursor pagination (fetching older items)
    if before_created_at is not None and before_id is not None:
        query = query.where(
            or_(
                TimelineItem.created_at < before_created_at,
                and_(
                    TimelineItem.created_at == before_created_at,
                    TimelineItem.id < before_id
                )
            )
        )

    # Order newest first for database fetch
    query = query.order_by(desc(TimelineItem.created_at), desc(TimelineItem.id)).limit(limit + 1)
    result = await db.execute(query)
    raw_items = result.scalars().all()

    has_more = len(raw_items) > limit
    items_slice = raw_items[:limit]

    next_cursor_created_at = None
    next_cursor_id = None
    if has_more and items_slice:
        oldest_item = items_slice[-1]
        next_cursor_created_at = oldest_item.created_at
        next_cursor_id = oldest_item.id

    # Reverse items so they are delivered in chronological order (oldest -> newest) for display
    chronological_items = list(reversed(items_slice))
    serialized = [serialize_timeline_item(it) for it in chronological_items]

    return TimelineFeedResponse(
        items=serialized,
        has_more=has_more,
        next_cursor_created_at=next_cursor_created_at,
        next_cursor_id=next_cursor_id
    )

@router.get("/items/{item_id}", response_model=TimelineItemResponse)
async def get_timeline_item(
    item_id: str,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    stmt = (
        select(TimelineItem)
        .where(TimelineItem.id == item_id, TimelineItem.room_id == room.id)
        .options(*_timeline_load_options())
    )
    item = (await db.execute(stmt)).scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Timeline item not found")
    return serialize_timeline_item(item)

class SendTimelineMessageRequest(BaseModel):
    message_text: Optional[str] = None
    reply_to_item_id: Optional[str] = None
    ref_entry_id: Optional[str] = None
    attachment_ids: List[str] = []
    idempotency_key: Optional[str] = None

@router.post("/messages", response_model=TimelineItemResponse, status_code=status.HTTP_201_CREATED)
async def post_timeline_message(
    data: SendTimelineMessageRequest,
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    # Idempotency check: prevent duplicate sends on double-tap
    if data.idempotency_key:
        stmt_dup = select(TimelineItem).where(
            TimelineItem.room_id == room.id,
            TimelineItem.idempotency_key == data.idempotency_key
        ).options(*_timeline_load_options())
        existing = (await db.execute(stmt_dup)).scalar_one_or_none()
        if existing:
            return serialize_timeline_item(existing)

    if not data.message_text and not data.attachment_ids and not data.ref_entry_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot send an empty message"
        )

    # Determine kind
    if data.attachment_ids and not data.message_text:
        item_kind = TimelineItemKind.PHOTO
    else:
        item_kind = TimelineItemKind.MESSAGE

    now = datetime.now(timezone.utc)
    item = TimelineItem(
        room_id=room.id,
        kind=item_kind,
        sender_id=user.id,
        reply_to_item_id=data.reply_to_item_id,
        ref_entry_id=data.ref_entry_id,
        body=data.message_text.strip() if data.message_text else None,
        delivered_at=now,
        idempotency_key=data.idempotency_key
    )
    db.add(item)
    await db.flush()

    # Link media attachments to this timeline item
    if data.attachment_ids:
        stmt_media = select(MediaFile).where(
            MediaFile.id.in_(data.attachment_ids),
            MediaFile.room_id == room.id
        )
        media_files = (await db.execute(stmt_media)).scalars().all()
        for mf in media_files:
            mf.timeline_item_id = item.id

    await db.commit()

    # Broadcast ID only over WebSocket per Section 5
    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "TIMELINE_UPDATE",
        "item_id": item.id,
        "kind": item.kind.value
    })

    # Reload with relationships
    stmt_reload = (
        select(TimelineItem)
        .where(TimelineItem.id == item.id)
        .options(*_timeline_load_options())
    )
    reloaded = (await db.execute(stmt_reload)).scalar_one()
    return serialize_timeline_item(reloaded)

@router.post("/seen")
async def mark_timeline_seen(
    last_item_id: Optional[str] = None,
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    now = datetime.now(timezone.utc)

    # Mark unseen items sent by the other member as seen
    stmt = select(TimelineItem).where(
        TimelineItem.room_id == room.id,
        TimelineItem.sender_id != user.id,
        TimelineItem.seen_at == None
    )
    unseen_items = (await db.execute(stmt)).scalars().all()
    for item in unseen_items:
        item.seen_at = now

    await db.commit()

    # Broadcast read tick update
    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "READ_UPDATE",
        "user_id": user.id,
        "seen_at": now.isoformat()
    })

    return {"message": "Timeline marked as seen", "count": len(unseen_items)}
