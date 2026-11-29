from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime
from backend.app.models.media import MediaSource

class MediaResponse(BaseModel):
    id: str
    room_id: str
    uploaded_by: Optional[str]
    source: MediaSource
    original_filename: Optional[str]
    mime_type: str
    file_size_bytes: int
    width: Optional[int] = None
    height: Optional[int] = None
    created_at: datetime
    url: str
    thumbnail_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)
