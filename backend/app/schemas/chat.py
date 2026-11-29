from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List
from datetime import datetime
from backend.app.schemas.auth import UserResponse
from backend.app.schemas.media import MediaResponse

class EntryRefSummary(BaseModel):
    id: str
    description: str
    amount_paise: int
    entry_type: str
    status: str

    model_config = ConfigDict(from_attributes=True)

class MessageReplySummary(BaseModel):
    id: str
    sender_name: str
    message_text: Optional[str]

class MessageCreate(BaseModel):
    message_text: Optional[str] = None
    reply_to_id: Optional[str] = None
    entry_ref_id: Optional[str] = None
    attachment_ids: List[str] = []

class MessageResponse(BaseModel):
    id: str
    room_id: str
    sender_id: Optional[str]
    message_text: Optional[str]
    reply_to_id: Optional[str]
    entry_ref_id: Optional[str]
    created_at: datetime
    sender: Optional[UserResponse] = None
    attachments: List[MediaResponse] = []
    reply_to: Optional[MessageReplySummary] = None
    entry_ref: Optional[EntryRefSummary] = None

    model_config = ConfigDict(from_attributes=True)
