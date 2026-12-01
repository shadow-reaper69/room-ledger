from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List
from datetime import datetime
from backend.app.models.room import RoomRole
from backend.app.schemas.auth import UserResponse

class RoomMemberResponse(BaseModel):
    id: str
    user_id: str
    role: RoomRole
    joined_at: datetime
    user: Optional[UserResponse] = None

    model_config = ConfigDict(from_attributes=True)

class RoomCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    opening_balance_paise: int = Field(default=0)

class CategoryResponse(BaseModel):
    id: str
    name: str
    icon: str

    model_config = ConfigDict(from_attributes=True)

class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    icon: str = Field(default="tag", max_length=30)

class RoomResponse(BaseModel):
    id: str
    name: str
    currency: str
    opening_balance_paise: int
    created_by: Optional[str]
    created_at: datetime
    current_user_role: Optional[RoomRole] = None
    members: List[RoomMemberResponse] = []
    categories: List[CategoryResponse] = []

    model_config = ConfigDict(from_attributes=True)

class RoomInviteCreate(BaseModel):
    role: RoomRole = RoomRole.CHECKER

class RoomInviteResponse(BaseModel):
    id: str
    room_id: str
    invite_code: str
    role: RoomRole
    expires_at: datetime
    is_expired: bool
    used_at: Optional[datetime]
    revoked_at: Optional[datetime] = None
    invite_url: str

class InviteDetailsResponse(BaseModel):
    room_name: str
    inviter_name: str
    role: RoomRole
    expires_at: datetime
    is_valid: bool
    status: str = "VALID"
    reason: Optional[str] = None
