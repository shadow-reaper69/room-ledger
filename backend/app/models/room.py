import enum
from sqlalchemy import Column, String, BigInteger, DateTime, ForeignKey, Enum, UniqueConstraint
from sqlalchemy.orm import relationship
from backend.app.database import Base
from backend.app.models.base import generate_uuid, utc_now

class RoomRole(str, enum.Enum):
    MANAGER = "MANAGER"
    CHECKER = "CHECKER"

class Room(Base):
    __tablename__ = "rooms"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(100), nullable=False)
    currency = Column(String(3), default="INR", nullable=False)
    opening_balance_paise = Column(BigInteger, default=0, nullable=False)
    created_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    creator = relationship("User", back_populates="created_rooms")
    members = relationship("RoomMember", back_populates="room", cascade="all, delete-orphan")
    invites = relationship("RoomInvite", back_populates="room", cascade="all, delete-orphan")
    categories = relationship("Category", back_populates="room", cascade="all, delete-orphan")
    entries = relationship("Entry", back_populates="room", cascade="all, delete-orphan")
    messages = relationship("Message", back_populates="room", cascade="all, delete-orphan")
    media_files = relationship("MediaFile", back_populates="room", cascade="all, delete-orphan")
    activity_events = relationship("ActivityEvent", back_populates="room", cascade="all, delete-orphan")

class RoomMember(Base):
    __tablename__ = "room_members"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(Enum(RoomRole), nullable=False)
    joined_at = Column(DateTime(timezone=True), default=utc_now)

    room = relationship("Room", back_populates="members")
    user = relationship("User", back_populates="memberships")

    __table_args__ = (
        UniqueConstraint("room_id", "user_id", name="uq_room_user"),
        UniqueConstraint("room_id", "role", name="uq_room_role"),
    )

class RoomInvite(Base):
    __tablename__ = "room_invites"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    invite_code = Column(String(64), unique=True, nullable=False, index=True)
    role = Column(Enum(RoomRole), default=RoomRole.CHECKER, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used_by = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    used_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    room = relationship("Room", back_populates="invites")

class Category(Base):
    __tablename__ = "categories"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    room_id = Column(String(36), ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(50), nullable=False)
    icon = Column(String(30), default="tag", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    room = relationship("Room", back_populates="categories")
    entries = relationship("Entry", back_populates="category")

    __table_args__ = (
        UniqueConstraint("room_id", "name", name="uq_room_category_name"),
    )
