from datetime import datetime, date, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from backend.app.config import settings
from backend.app.database import get_db
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember, Category, RoomRole
from backend.app.models.entry import Entry, EntryVersion, EntryCheck, EntryType, EntryStatus, CheckAction
from backend.app.models.chat import Message
from backend.app.models.activity import ActivityEvent
from backend.app.utils.security import hash_password

router = APIRouter(prefix="/api/dev", tags=["dev"])

@router.post("/seed")
async def seed_dev_data(db: AsyncSession = Depends(get_db)):
    if settings.is_production:
        raise HTTPException(status_code=404, detail="Not found")
    """
    Development-only seeder that sets up a production-realistic Room:
    - Manager: alex@room.local / Password123!
    - Checker: sam@room.local / Password123!
    - Room: "Flat 402, Indiranagar"
    - Realistic entries with paise math, categories, questions, answers, and chat.
    """
    # 1. Create or fetch users
    stmt_alex = select(User).where(User.email == "alex@room.app")
    alex = (await db.execute(stmt_alex)).scalar_one_or_none()
    if not alex:
        alex = User(
            email="alex@room.app",
            hashed_password=hash_password("Password123!"),
            full_name="Alex Rivera"
        )
        db.add(alex)

    stmt_sam = select(User).where(User.email == "sam@room.app")
    sam = (await db.execute(stmt_sam)).scalar_one_or_none()
    if not sam:
        sam = User(
            email="sam@room.app",
            hashed_password=hash_password("Password123!"),
            full_name="Sam Patel"
        )
        db.add(sam)

    await db.flush()

    # 2. Create Room
    stmt_room = select(Room).where(Room.name == "Flat 402, Indiranagar")
    room = (await db.execute(stmt_room)).scalar_one_or_none()
    if not room:
        room = Room(
            name="Flat 402, Indiranagar",
            currency="INR",
            opening_balance_paise=500000, # ₹5,000 opening pool
            created_by=alex.id
        )
        db.add(room)
        await db.flush()

        # Members
        db.add(RoomMember(room_id=room.id, user_id=alex.id, role=RoomRole.MANAGER))
        db.add(RoomMember(room_id=room.id, user_id=sam.id, role=RoomRole.CHECKER))

        # Categories
        cat_groceries = Category(room_id=room.id, name="Groceries", icon="shopping-cart")
        cat_utilities = Category(room_id=room.id, name="Utilities", icon="zap")
        cat_wifi = Category(room_id=room.id, name="Internet & Wi-Fi", icon="wifi")
        cat_home = Category(room_id=room.id, name="House Repairs", icon="home")
        db.add_all([cat_groceries, cat_utilities, cat_wifi, cat_home])
        await db.flush()

        today = date.today()

        # Entry 1: Groceries (SEEN by Sam)
        e1 = Entry(
            room_id=room.id,
            category_id=cat_groceries.id,
            created_by=alex.id,
            entry_type=EntryType.EXPENSE,
            amount_paise=124000, # ₹1,240.00
            description="Weekly Vegetables & Staples",
            entry_date=today - timedelta(days=2),
            notes="Nature's Basket purchase",
            status=EntryStatus.SEEN
        )
        db.add(e1)
        await db.flush()
        db.add(EntryCheck(entry_id=e1.id, user_id=sam.id, action=CheckAction.SEEN))

        # Entry 2: High Speed Fiber (QUESTION asked by Sam & ANSWERED by Alex)
        e2 = Entry(
            room_id=room.id,
            category_id=cat_wifi.id,
            created_by=alex.id,
            entry_type=EntryType.EXPENSE,
            amount_paise=117900, # ₹1,179.00
            description="Airtel Fiber 200Mbps Bill",
            entry_date=today - timedelta(days=1),
            notes="Monthly renewal with GST",
            status=EntryStatus.ANSWERED
        )
        db.add(e2)
        await db.flush()
        db.add(EntryCheck(
            entry_id=e2.id,
            user_id=sam.id,
            action=CheckAction.QUESTION,
            comment="Is this the plan with unlimited data?"
        ))
        db.add(EntryCheck(
            entry_id=e2.id,
            user_id=alex.id,
            action=CheckAction.ANSWER,
            comment="Yes, 3.3TB cap with Disney+ Hotstar included."
        ))

        # Entry 3: Recent Income from Sam
        e3 = Entry(
            room_id=room.id,
            category_id=cat_groceries.id,
            created_by=alex.id,
            entry_type=EntryType.INCOME,
            amount_paise=500000, # ₹5,000.00
            description="Sam shared contribution for November",
            entry_date=today,
            status=EntryStatus.NEW
        )
        db.add(e3)

        # Activity Events
        db.add(ActivityEvent(
            room_id=room.id,
            actor_id=alex.id,
            event_type="ROOM_CREATED",
            description="Alex Rivera created Flat 402, Indiranagar"
        ))
        db.add(ActivityEvent(
            room_id=room.id,
            actor_id=sam.id,
            event_type="MEMBER_JOINED",
            description="Sam Patel joined as Checker"
        ))
        db.add(ActivityEvent(
            room_id=room.id,
            actor_id=alex.id,
            event_type="ENTRY_CREATED",
            description="Alex Rivera added Weekly Vegetables & Staples (−₹1,240.00)"
        ))

        # Chat conversation
        m1 = Message(
            room_id=room.id,
            sender_id=alex.id,
            message_text="Hey Sam! Welcome to our private ledger space. All expenses and receipts will be updated here.",
            created_at=datetime.now(timezone.utc) - timedelta(hours=5)
        )
        db.add(m1)
        await db.flush()

        m2 = Message(
            room_id=room.id,
            sender_id=sam.id,
            message_text="Looks super clean. I can see the Wi-Fi and grocery entries clearly.",
            reply_to_id=m1.id,
            entry_ref_id=e1.id,
            created_at=datetime.now(timezone.utc) - timedelta(hours=3)
        )
        db.add(m2)

    await db.commit()

    return {
        "message": "Dev seed successfully loaded",
        "manager": "alex@room.app / Password123!",
        "checker": "sam@room.app / Password123!",
        "room_name": "Flat 402, Indiranagar"
    }
