import enum
from sqlalchemy import Column, String, DateTime, ForeignKey, Enum, Text, Index, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import relationship
from backend.app.database import Base
from backend.app.models.base import generate_uuid, utc_now

class TimelineItemKind(str, enum.Enum):
    MESSAGE = "MESSAGE"
    PHOTO = "PHOTO"
    ENTRY = "ENTRY"
    SYSTEM = "SYSTEM"

class TimelineItem(Base):
    __tablename__ = "timeline_items"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    kind = Column(Enum(TimelineItemKind), nullable=False, index=True)
    sender_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    ref_entry_id = Column(String(36), ForeignKey("entries.id", ondelete="CASCADE"), nullable=True, index=True)
    ref_message_id = Column(String(36), ForeignKey("messages.id", ondelete="SET NULL"), nullable=True)
    reply_to_item_id = Column(String(36), ForeignKey("timeline_items.id", ondelete="SET NULL"), nullable=True)
    body = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    delivered_at = Column(DateTime(timezone=True), nullable=True)
    seen_at = Column(DateTime(timezone=True), nullable=True)
    idempotency_key = Column(String(64), nullable=True)

    # Relationships
    room = relationship("Room")
    sender = relationship("User")
    ref_entry = relationship("Entry")
    reply_to = relationship("TimelineItem", remote_side=[id])
    media_files = relationship("MediaFile", back_populates="timeline_item", cascade="all, delete-orphan")

    __table_args__ = (
        Index("idx_timeline_keyset", "room_id", "created_at", "id"),
        UniqueConstraint("room_id", "idempotency_key", name="uq_timeline_room_idempotency"),
    )
