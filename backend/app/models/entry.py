import enum
from sqlalchemy import Column, String, BigInteger, Date, DateTime, ForeignKey, Enum, Boolean, Text, Integer, Table
from sqlalchemy.orm import relationship
from backend.app.database import Base
from backend.app.models.base import generate_uuid, utc_now

class EntryType(str, enum.Enum):
    EXPENSE = "EXPENSE"
    INCOME = "INCOME"

class EntryStatus(str, enum.Enum):
    NEW = "NEW"
    SEEN = "SEEN"
    QUESTION = "QUESTION"
    ANSWERED = "ANSWERED"

class CheckAction(str, enum.Enum):
    SEEN = "SEEN"
    QUESTION = "QUESTION"
    ANSWER = "ANSWER"

# Association table between entries and media (receipts)
entry_receipts = Table(
    "entry_receipts",
    Base.metadata,
    Column("entry_id", String(36), ForeignKey("entries.id", ondelete="CASCADE"), primary_key=True),
    Column("media_id", String(36), ForeignKey("media_files.id", ondelete="CASCADE"), primary_key=True),
)

class Entry(Base):
    __tablename__ = "entries"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    category_id = Column(String(36), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True, index=True)
    created_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    entry_type = Column(Enum(EntryType), nullable=False)
    amount_paise = Column(BigInteger, nullable=False)
    description = Column(String(255), nullable=False)
    entry_date = Column(Date, nullable=False, index=True)
    notes = Column(Text, nullable=True)
    status = Column(Enum(EntryStatus), default=EntryStatus.NEW, nullable=False, index=True)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    deleted_reason = Column(Text, nullable=True)
    deleted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    room = relationship("Room", back_populates="entries")
    category = relationship("Category", back_populates="entries")
    creator = relationship("User")
    receipts = relationship("MediaFile", secondary=entry_receipts, back_populates="entries")
    versions = relationship("EntryVersion", back_populates="entry", cascade="all, delete-orphan", order_by="desc(EntryVersion.version_number)")
    checks = relationship("EntryCheck", back_populates="entry", cascade="all, delete-orphan", order_by="EntryCheck.created_at")

class EntryVersion(Base):
    __tablename__ = "entry_versions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    entry_id = Column(String(36), ForeignKey("entries.id", ondelete="CASCADE"), nullable=False, index=True)
    version_number = Column(Integer, nullable=False)
    category_id = Column(String(36), ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    entry_type = Column(Enum(EntryType), nullable=False)
    amount_paise = Column(BigInteger, nullable=False)
    description = Column(String(255), nullable=False)
    entry_date = Column(Date, nullable=False)
    notes = Column(Text, nullable=True)
    edited_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    entry = relationship("Entry", back_populates="versions")
    editor = relationship("User")

class EntryCheck(Base):
    __tablename__ = "entry_checks"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    entry_id = Column(String(36), ForeignKey("entries.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action = Column(Enum(CheckAction), nullable=False)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    entry = relationship("Entry", back_populates="checks")
    user = relationship("User")
