import enum
from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from backend.app.database import Base
from backend.app.models.base import generate_uuid, utc_now
from backend.app.models.entry import entry_receipts

class MediaSource(str, enum.Enum):
    RECEIPT = "RECEIPT"
    CHAT = "CHAT"

class MediaFile(Base):
    __tablename__ = "media_files"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    source = Column(Enum(MediaSource), nullable=False, index=True)
    storage_key = Column(String(255), nullable=False)
    thumbnail_key = Column(String(255), nullable=True)
    original_filename = Column(String(255), nullable=True)
    mime_type = Column(String(50), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    timeline_item_id = Column(String(36), ForeignKey("timeline_items.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    room = relationship("Room", back_populates="media_files")
    uploader = relationship("User")
    timeline_item = relationship("TimelineItem", back_populates="media_files")
    entries = relationship("Entry", secondary=entry_receipts, back_populates="receipts")
    messages = relationship("Message", secondary="message_attachments", back_populates="attachments")
