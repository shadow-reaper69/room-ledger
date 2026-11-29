import io
import csv
from datetime import datetime, date
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from sqlalchemy.orm import selectinload

from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember
from backend.app.models.entry import Entry, EntryType, EntryStatus
from backend.app.models.activity import ActivityEvent, Notification
from backend.app.schemas.auth import UserResponse
from backend.app.routers.deps import get_current_user, get_room_and_membership

router = APIRouter(prefix="/api/rooms/{room_id}", tags=["reports"])

class MonthlyReportItem(BaseModel):
    month: str  # YYYY-MM
    income_paise: int
    expense_paise: int
    net_paise: int

class CategorySpendingItem(BaseModel):
    category_id: Optional[str]
    category_name: str
    amount_paise: int
    percentage: float
    entries_count: int

class ActivityEventResponse(BaseModel):
    id: str
    room_id: str
    actor_id: Optional[str]
    event_type: str
    description: str
    entry_id: Optional[str]
    created_at: datetime
    actor: Optional[UserResponse] = None

    model_config = ConfigDict(from_attributes=True)

class NotificationResponse(BaseModel):
    id: str
    room_id: str
    recipient_id: str
    title: str
    body: str
    entry_id: Optional[str]
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

@router.get("/reports/monthly", response_model=List[MonthlyReportItem])
async def get_monthly_report(
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    # Fetch all non-deleted entries for room
    stmt = (
        select(Entry)
        .where(Entry.room_id == room.id, Entry.is_deleted == False)
        .order_by(Entry.entry_date.asc())
    )
    result = await db.execute(stmt)
    entries = result.scalars().all()

    # Aggregate by YYYY-MM
    months_map: dict[str, dict[str, int]] = {}
    for e in entries:
        m_str = e.entry_date.strftime("%Y-%m")
        if m_str not in months_map:
            months_map[m_str] = {"income": 0, "expense": 0}
        if e.entry_type == EntryType.INCOME:
            months_map[m_str]["income"] += e.amount_paise
        else:
            months_map[m_str]["expense"] += e.amount_paise

    report = []
    for m_str in sorted(months_map.keys()):
        inc = months_map[m_str]["income"]
        exp = months_map[m_str]["expense"]
        report.append(MonthlyReportItem(
            month=m_str,
            income_paise=inc,
            expense_paise=exp,
            net_paise=inc - exp
        ))
    return report

@router.get("/reports/categories", response_model=List[CategorySpendingItem])
async def get_category_spending(
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    # Only expenses are categorized in spending breakdown
    stmt = (
        select(
            Entry.category_id,
            func.coalesce(func.sum(Entry.amount_paise), 0).label("total_paise"),
            func.count(Entry.id).label("entry_count")
        )
        .where(
            Entry.room_id == room.id,
            Entry.is_deleted == False,
            Entry.entry_type == EntryType.EXPENSE
        )
        .group_by(Entry.category_id)
        .order_by(desc("total_paise"))
    )
    result = await db.execute(stmt)
    rows = result.all()

    # Load categories mapping
    stmt_cats = select(Room).where(Room.id == room.id).options(selectinload(Room.categories))
    room_cats = (await db.execute(stmt_cats)).scalar_one().categories
    cat_names = {c.id: c.name for c in room_cats}

    total_spent = sum(r[1] for r in rows) if rows else 0

    items = []
    for cat_id, amt, count in rows:
        pct = (amt / total_spent * 100) if total_spent > 0 else 0.0
        name = cat_names.get(cat_id, "General / Uncategorized")
        items.append(CategorySpendingItem(
            category_id=cat_id,
            category_name=name,
            amount_paise=amt,
            percentage=round(pct, 1),
            entries_count=count
        ))
    return items

@router.get("/reports/export-csv")
async def export_csv(
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = (
        select(Entry)
        .where(Entry.room_id == room.id, Entry.is_deleted == False)
        .options(
            selectinload(Entry.category),
            selectinload(Entry.creator),
            selectinload(Entry.receipts)
        )
        .order_by(desc(Entry.entry_date))
    )
    entries = (await db.execute(stmt)).scalars().all()

    output = io.StringIO()
    writer = csv.writer(output)
    # Write CSV Header
    writer.writerow([
        "Date", "Description", "Type", "Amount (INR)",
        "Category", "Status", "Notes", "Receipts Attached", "Recorded By"
    ])

    for e in entries:
        amt_str = f"{e.amount_paise / 100:.2f}"
        writer.writerow([
            e.entry_date.isoformat(),
            e.description,
            e.entry_type.value,
            amt_str,
            e.category.name if e.category else "General",
            e.status.value,
            e.notes or "",
            len(e.receipts),
            e.creator.full_name if e.creator else ""
        ])

    output.seek(0)
    # Prefix UTF-8 BOM so Excel opens it with proper Indian formatting without charset issues
    content = "\ufeff" + output.getvalue()

    return StreamingResponse(
        io.StringIO(content),
        media_type="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename=room_{room.name.lower().replace(' ', '_')}_entries.csv"
        }
    )

@router.get("/activity", response_model=List[ActivityEventResponse])
async def list_activity(
    limit: int = 50,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = (
        select(ActivityEvent)
        .where(ActivityEvent.room_id == room.id)
        .options(selectinload(ActivityEvent.actor))
        .order_by(desc(ActivityEvent.created_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    events = result.scalars().all()
    return events

@router.get("/notifications", response_model=List[NotificationResponse])
async def list_notifications(
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = (
        select(Notification)
        .where(
            Notification.room_id == room.id,
            Notification.recipient_id == user.id
        )
        .order_by(desc(Notification.created_at))
        .limit(20)
    )
    result = await db.execute(stmt)
    notifs = result.scalars().all()
    return notifs

@router.post("/notifications/read")
async def mark_notifications_read(
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = (
        select(Notification)
        .where(
            Notification.room_id == room.id,
            Notification.recipient_id == user.id,
            Notification.is_read == False
        )
    )
    notifs = (await db.execute(stmt)).scalars().all()
    for n in notifs:
        n.is_read = True
    await db.commit()
    return {"message": "Notifications marked as read"}
