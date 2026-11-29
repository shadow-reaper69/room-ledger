from sqlalchemy import Column, String, DateTime, ForeignKey, Text, Table
from sqlalchemy.orm import relationship
from backend.app.database import Base
from backend.app.models.base import generate_uuid, utc_now

message_attachments = Table(
    "message_attachments",
    Base.metadata,
    Column("message_id", String(36), ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True),
    Column("media_id", String(36), ForeignKey("media_files.id", ondelete="CASCADE"), primary_key=True),
)

class Message(Base):
    __tablename__ = "messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    message_text = Column(Text, nullable=True)
    reply_to_id = Column(String(36), ForeignKey("messages.id", ondelete="SET NULL"), nullable=True)
    entry_ref_id = Column(String(36), ForeignKey("entries.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, index=True)

    room = relationship("Room", back_populates="messages")
    sender = relationship("User")
    reply_to = relationship("Message", remote_side=[id])
    entry_ref = relationship("Entry")
    attachments = relationship("MediaFile", secondary=message_attachments, back_populates="messages")

class MessageRead(Base):
    __tablename__ = "message_reads"

    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), primary_key=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    last_read_message_id = Column(String(36), ForeignKey("messages.id", ondelete="CASCADE"), nullable=True)
    read_at = Column(DateTime(timezone=True), default=utc_now)
