from pydantic import BaseModel, ConfigDict
from typing import Optional, List
from datetime import datetime
from backend.app.models.timeline import TimelineItemKind
from backend.app.schemas.auth import UserResponse
from backend.app.schemas.entry import EntryResponse
from backend.app.schemas.media import MediaResponse

class TimelineReplySnippet(BaseModel):
    id: str
    kind: TimelineItemKind
    sender_name: Optional[str] = None
    body: Optional[str] = None
    ref_entry_desc: Optional[str] = None

class TimelineItemResponse(BaseModel):
    id: str
    room_id: str
    kind: TimelineItemKind
    sender_id: Optional[str] = None
    sender: Optional[UserResponse] = None
    ref_entry_id: Optional[str] = None
    ref_entry: Optional[EntryResponse] = None
    reply_to_item_id: Optional[str] = None
    reply_to: Optional[TimelineReplySnippet] = None
    body: Optional[str] = None
    created_at: datetime
    delivered_at: Optional[datetime] = None
    seen_at: Optional[datetime] = None
    idempotency_key: Optional[str] = None
    media_files: List[MediaResponse] = []

    model_config = ConfigDict(from_attributes=True)

class TimelineFeedResponse(BaseModel):
    items: List[TimelineItemResponse]
    has_more: bool
    next_cursor_created_at: Optional[datetime] = None
    next_cursor_id: Optional[str] = None
