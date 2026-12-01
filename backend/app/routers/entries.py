from datetime import datetime, date, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, desc
from sqlalchemy.orm import selectinload

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember, RoomRole
from backend.app.models.timeline import TimelineItem, TimelineItemKind
from backend.app.models.entry import (
    Entry, EntryVersion, EntryCheck, EntryType, EntryStatus, CheckAction, entry_receipts
)
from backend.app.models.media import MediaFile, MediaSource
from backend.app.schemas.entry import (
    EntryCreate, EntryUpdate, EntryDelete, EntryResponse,
    BalanceSummary, EntryCheckCreate, EntryCheckResponse, EntryVersionResponse
)
from backend.app.schemas.media import MediaResponse
from backend.app.utils.images import process_and_save_image
from backend.app.routers.deps import (
    get_current_user, get_room_and_membership, require_manager,
    log_activity, create_notification
)

router = APIRouter(prefix="/api/rooms/{room_id}", tags=["entries"])

def format_media_response(media: MediaFile) -> MediaResponse:
    # URL pointing to secure media download endpoint
    return MediaResponse(
        id=media.id,
        room_id=media.room_id,
        uploaded_by=media.uploaded_by,
        source=media.source,
        original_filename=media.original_filename,
        mime_type=media.mime_type,
        file_size_bytes=media.file_size_bytes,
        width=media.width,
        height=media.height,
        created_at=media.created_at,
        url=f"/api/rooms/{media.room_id}/media/{media.id}",
        thumbnail_url=f"/api/rooms/{media.room_id}/media/{media.id}/thumb" if media.thumbnail_key else None
    )

@router.get("/balance", response_model=BalanceSummary)
async def get_room_balance(
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    # Calculate overall totals for non-deleted entries
    stmt_totals = (
        select(
            Entry.entry_type,
            func.coalesce(func.sum(Entry.amount_paise), 0)
        )
        .where(
            Entry.room_id == room.id,
            Entry.is_deleted == False
        )
        .group_by(Entry.entry_type)
    )
    result_totals = await db.execute(stmt_totals)
    totals_map = {row[0]: row[1] for row in result_totals.all()}

    total_income = totals_map.get(EntryType.INCOME, 0)
    total_expense = totals_map.get(EntryType.EXPENSE, 0)
    current_balance = room.opening_balance_paise + total_income - total_expense

    # Calculate current month's totals
    today = date.today()
    first_of_month = date(today.year, today.month, 1)

    stmt_month = (
        select(
            Entry.entry_type,
            func.coalesce(func.sum(Entry.amount_paise), 0)
        )
        .where(
            Entry.room_id == room.id,
            Entry.is_deleted == False,
            Entry.entry_date >= first_of_month
        )
        .group_by(Entry.entry_type)
    )
    result_month = await db.execute(stmt_month)
    month_map = {row[0]: row[1] for row in result_month.all()}

    return BalanceSummary(
        opening_balance_paise=room.opening_balance_paise,
        total_income_paise=total_income,
        total_expense_paise=total_expense,
        current_balance_paise=current_balance,
        this_month_income_paise=month_map.get(EntryType.INCOME, 0),
        this_month_expense_paise=month_map.get(EntryType.EXPENSE, 0),
        currency=room.currency
    )

@router.get("/entries", response_model=List[EntryResponse])
async def list_entries(
    month: Optional[str] = Query(None, description="Format YYYY-MM"),
    category_id: Optional[str] = None,
    status: Optional[EntryStatus] = None,
    search: Optional[str] = None,
    include_deleted: bool = False,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    query = (
        select(Entry)
        .where(Entry.room_id == room.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user),
            selectinload(Entry.versions)
        )
        .order_by(desc(Entry.entry_date), desc(Entry.created_at))
    )

    if not include_deleted:
        query = query.where(Entry.is_deleted == False)

    if month:
        try:
            year, m = map(int, month.split("-"))
            start_d = date(year, m, 1)
            # End of month
            if m == 12:
                end_d = date(year + 1, 1, 1)
            else:
                end_d = date(year, m + 1, 1)
            query = query.where(and_(Entry.entry_date >= start_d, Entry.entry_date < end_d))
        except ValueError:
            pass

    if category_id:
        query = query.where(Entry.category_id == category_id)

    if status:
        query = query.where(Entry.status == status)

    if search:
        search_filter = f"%{search.strip()}%"
        query = query.where(
            (Entry.description.ilike(search_filter)) |
            (Entry.notes.ilike(search_filter))
        )

    results = await db.execute(query)
    entries = results.scalars().all()

    response_list = []
    for e in entries:
        resp = EntryResponse.model_validate(e)
        resp.receipts = [format_media_response(m) for m in e.receipts]
        resp.versions_count = len(e.versions)
        response_list.append(resp)

    return response_list

@router.post("/entries", response_model=EntryResponse, status_code=status.HTTP_201_CREATED)
async def create_entry(
    data: EntryCreate,
    user: User = Depends(get_current_user),
    room_and_member = Depends(require_manager),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    entry = Entry(
        room_id=room.id,
        category_id=data.category_id,
        created_by=user.id,
        entry_type=data.entry_type,
        amount_paise=data.amount_paise,
        description=data.description.strip(),
        entry_date=data.entry_date,
        notes=data.notes.strip() if data.notes else None,
        status=EntryStatus.NEW
    )
    db.add(entry)
    await db.flush()

    # Link receipts if provided
    if data.receipt_ids:
        stmt_media = select(MediaFile).where(
            MediaFile.id.in_(data.receipt_ids),
            MediaFile.room_id == room.id
        )
        receipt_files = (await db.execute(stmt_media)).scalars().all()
        entry.receipts = list(receipt_files)

    amt_formatted = f"₹{data.amount_paise / 100:,.2f}"
    prefix = "+" if data.entry_type == EntryType.INCOME else "−"

    # Create corresponding Timeline item in the same transaction per Section 6
    timeline_entry = TimelineItem(
        room_id=room.id,
        kind=TimelineItemKind.ENTRY,
        sender_id=user.id,
        ref_entry_id=entry.id,
        body=f"{data.description} ({prefix}{amt_formatted})"
    )
    db.add(timeline_entry)

    # Activity log
    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type="ENTRY_CREATED",
        description=f"{user.full_name} added {data.description} ({prefix}{amt_formatted})",
        entry_id=entry.id
    )

    # Notify other member (Checker)
    stmt_other = select(RoomMember).where(
        RoomMember.room_id == room.id,
        RoomMember.user_id != user.id
    )
    other_member = (await db.execute(stmt_other)).scalar_one_or_none()
    if other_member:
        await create_notification(
            db=db,
            room_id=room.id,
            recipient_id=other_member.user_id,
            title="New Entry",
            body=f"{data.description} ({prefix}{amt_formatted})",
            entry_id=entry.id
        )

    await db.commit()

    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "TIMELINE_UPDATE",
        "item_id": timeline_entry.id,
        "kind": "ENTRY",
        "entry_id": entry.id
    })

    # Reload entry
    stmt_reload = (
        select(Entry)
        .where(Entry.id == entry.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user),
            selectinload(Entry.versions)
        )
    )
    reloaded = (await db.execute(stmt_reload)).scalar_one()
    resp = EntryResponse.model_validate(reloaded)
    resp.receipts = [format_media_response(m) for m in reloaded.receipts]
    return resp

@router.get("/entries/{entry_id}", response_model=EntryResponse)
async def get_entry(
    entry_id: str,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    stmt = (
        select(Entry)
        .where(Entry.id == entry_id, Entry.room_id == room.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user),
            selectinload(Entry.versions)
        )
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found in this room")

    resp = EntryResponse.model_validate(entry)
    resp.receipts = [format_media_response(m) for m in entry.receipts]
    resp.versions_count = len(entry.versions)
    return resp

@router.put("/entries/{entry_id}", response_model=EntryResponse)
async def edit_entry(
    entry_id: str,
    data: EntryUpdate,
    user: User = Depends(get_current_user),
    room_and_member = Depends(require_manager),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    stmt = (
        select(Entry)
        .where(Entry.id == entry_id, Entry.room_id == room.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.versions),
            selectinload(Entry.checks)
        )
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    # Record snapshot in entry_versions before altering
    current_version_count = len(entry.versions)
    version = EntryVersion(
        entry_id=entry.id,
        version_number=current_version_count + 1,
        category_id=entry.category_id,
        entry_type=entry.entry_type,
        amount_paise=entry.amount_paise,
        description=entry.description,
        entry_date=entry.entry_date,
        notes=entry.notes,
        edited_by=user.id
    )
    db.add(version)

    # Apply updates
    if data.entry_type is not None:
        entry.entry_type = data.entry_type
    if data.amount_paise is not None:
        entry.amount_paise = data.amount_paise
    if data.description is not None:
        entry.description = data.description.strip()
    if data.entry_date is not None:
        entry.entry_date = data.entry_date
    if data.category_id is not None:
        entry.category_id = data.category_id
    if data.notes is not None:
        entry.notes = data.notes.strip() if data.notes else None

    # Reset status back to NEW on edit (Per requirements: editing a seen entry sets it back to New)
    entry.status = EntryStatus.NEW
    entry.updated_at = datetime.now(timezone.utc)

    if data.receipt_ids is not None:
        stmt_media = select(MediaFile).where(
            MediaFile.id.in_(data.receipt_ids),
            MediaFile.room_id == room.id
        )
        receipt_files = (await db.execute(stmt_media)).scalars().all()
        entry.receipts = list(receipt_files)

    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type="ENTRY_EDITED",
        description=f"{user.full_name} edited {entry.description}",
        entry_id=entry.id
    )

    sys_item = TimelineItem(
        room_id=room.id,
        kind=TimelineItemKind.SYSTEM,
        sender_id=user.id,
        ref_entry_id=entry.id,
        body=f"Entry edited by {user.full_name}, back to New"
    )
    db.add(sys_item)

    await db.commit()

    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "TIMELINE_UPDATE",
        "item_id": sys_item.id,
        "kind": "SYSTEM",
        "entry_id": entry.id
    })

    # Query versions count directly and reload entry
    stmt_vcount = select(func.count(EntryVersion.id)).where(EntryVersion.entry_id == entry.id)
    v_count = (await db.execute(stmt_vcount)).scalar() or 0

    stmt_reload = (
        select(Entry)
        .where(Entry.id == entry.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user)
        )
        .execution_options(populate_existing=True)
    )
    reloaded = (await db.execute(stmt_reload)).scalar_one()
    resp = EntryResponse.model_validate(reloaded)
    resp.receipts = [format_media_response(m) for m in reloaded.receipts]
    resp.versions_count = v_count
    return resp

@router.delete("/entries/{entry_id}", response_model=EntryResponse)
async def delete_entry(
    entry_id: str,
    data: EntryDelete,
    user: User = Depends(get_current_user),
    room_and_member = Depends(require_manager),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    stmt = (
        select(Entry)
        .where(Entry.id == entry_id, Entry.room_id == room.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user),
            selectinload(Entry.versions)
        )
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    # Soft delete: hide-with-reason keeping history
    entry.is_deleted = True
    entry.deleted_reason = data.reason.strip()
    entry.deleted_at = datetime.now(timezone.utc)

    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type="ENTRY_DELETED",
        description=f"{user.full_name} deleted {entry.description}: \"{data.reason}\"",
        entry_id=entry.id
    )

    sys_item = TimelineItem(
        room_id=room.id,
        kind=TimelineItemKind.SYSTEM,
        sender_id=user.id,
        ref_entry_id=entry.id,
        body=f"Removed by Manager: {data.reason.strip()}"
    )
    db.add(sys_item)

    await db.commit()

    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "TIMELINE_UPDATE",
        "item_id": sys_item.id,
        "kind": "SYSTEM",
        "entry_id": entry.id
    })

    resp = EntryResponse.model_validate(entry)
    resp.receipts = [format_media_response(m) for m in entry.receipts]
    resp.versions_count = len(entry.versions)
    return resp

@router.post("/entries/{entry_id}/checks", response_model=EntryResponse)
async def perform_entry_check(
    entry_id: str,
    data: EntryCheckCreate,
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = (
        select(Entry)
        .where(Entry.id == entry_id, Entry.room_id == room.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user),
            selectinload(Entry.versions)
        )
    )
    entry = (await db.execute(stmt)).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")

    # Record the check event
    check_record = EntryCheck(
        entry_id=entry.id,
        user_id=user.id,
        action=data.action,
        comment=data.comment.strip() if data.comment else None
    )
    db.add(check_record)

    # Status transitions: New -> Seen, Question -> Answered
    if data.action == CheckAction.SEEN:
        entry.status = EntryStatus.SEEN
        event_desc = f"{user.full_name} marked {entry.description} as Looks good"
        notif_title = "Marked as Looks good"
        notif_body = f"{user.full_name} looked at {entry.description}"

    elif data.action == CheckAction.QUESTION:
        if not data.comment or not data.comment.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A question comment is required"
            )
        entry.status = EntryStatus.QUESTION
        event_desc = f"{user.full_name} asked a question on {entry.description}: \"{data.comment.strip()}\""
        notif_title = "Question on Entry"
        notif_body = f"{user.full_name} asked: \"{data.comment.strip()}\""

    elif data.action == CheckAction.ANSWER:
        if not data.comment or not data.comment.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An answer comment is required"
            )
        entry.status = EntryStatus.ANSWERED
        event_desc = f"{user.full_name} answered question on {entry.description}: \"{data.comment.strip()}\""
        notif_title = "Question Answered"
        notif_body = f"{user.full_name} answered: \"{data.comment.strip()}\""

    await log_activity(
        db=db,
        room_id=room.id,
        actor_id=user.id,
        event_type=f"ENTRY_{data.action.value}",
        description=event_desc,
        entry_id=entry.id
    )

    sys_item = TimelineItem(
        room_id=room.id,
        kind=TimelineItemKind.SYSTEM,
        sender_id=user.id,
        ref_entry_id=entry.id,
        body=event_desc
    )
    db.add(sys_item)

    # Notify other member
    stmt_other = select(RoomMember).where(
        RoomMember.room_id == room.id,
        RoomMember.user_id != user.id
    )
    other_member = (await db.execute(stmt_other)).scalar_one_or_none()
    if other_member:
        await create_notification(
            db=db,
            room_id=room.id,
            recipient_id=other_member.user_id,
            title=notif_title,
            body=notif_body,
            entry_id=entry.id
        )

    await db.commit()

    from backend.app.routers.chat import manager
    await manager.broadcast(room.id, {
        "type": "TIMELINE_UPDATE",
        "item_id": sys_item.id,
        "kind": "SYSTEM",
        "entry_id": entry.id
    })

    # Reload entry
    stmt_reload = (
        select(Entry)
        .where(Entry.id == entry.id)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts),
            selectinload(Entry.checks).selectinload(EntryCheck.user),
            selectinload(Entry.versions)
        )
        .execution_options(populate_existing=True)
    )
    reloaded = (await db.execute(stmt_reload)).scalar_one()
    resp = EntryResponse.model_validate(reloaded)
    resp.receipts = [format_media_response(m) for m in reloaded.receipts]
    resp.versions_count = len(reloaded.versions)
    return resp

@router.get("/entries/{entry_id}/versions", response_model=List[EntryVersionResponse])
async def get_entry_versions(
    entry_id: str,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member
    # Check entry belongs to room
    stmt_check = select(Entry).where(Entry.id == entry_id, Entry.room_id == room.id)
    entry = (await db.execute(stmt_check)).scalar_one_or_none()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found in this room")

    stmt = (
        select(EntryVersion)
        .where(EntryVersion.entry_id == entry_id)
        .options(selectinload(EntryVersion.editor))
        .order_by(desc(EntryVersion.version_number))
    )
    versions = (await db.execute(stmt)).scalars().all()
    return versions
