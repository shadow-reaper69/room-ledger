from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List
from datetime import date, datetime
from backend.app.models.entry import EntryType, EntryStatus, CheckAction
from backend.app.schemas.media import MediaResponse
from backend.app.schemas.auth import UserResponse
from backend.app.schemas.room import CategoryResponse

class EntryCheckResponse(BaseModel):
    id: str
    entry_id: str
    user_id: Optional[str]
    action: CheckAction
    comment: Optional[str]
    created_at: datetime
    user: Optional[UserResponse] = None

    model_config = ConfigDict(from_attributes=True)

class EntryVersionResponse(BaseModel):
    id: str
    entry_id: str
    version_number: int
    category_id: Optional[str]
    entry_type: EntryType
    amount_paise: int
    description: str
    entry_date: date
    notes: Optional[str]
    edited_by: Optional[str]
    created_at: datetime
    editor: Optional[UserResponse] = None

    model_config = ConfigDict(from_attributes=True)

class EntryCreate(BaseModel):
    entry_type: EntryType
    amount_paise: int = Field(gt=0, description="Amount in whole paise (positive integer)")
    description: str = Field(min_length=1, max_length=255)
    entry_date: date
    category_id: Optional[str] = None
    notes: Optional[str] = None
    receipt_ids: List[str] = []

class EntryUpdate(BaseModel):
    entry_type: Optional[EntryType] = None
    amount_paise: Optional[int] = Field(default=None, gt=0)
    description: Optional[str] = Field(default=None, min_length=1, max_length=255)
    entry_date: Optional[date] = None
    category_id: Optional[str] = None
    notes: Optional[str] = None
    receipt_ids: Optional[List[str]] = None

class EntryDelete(BaseModel):
    reason: str = Field(min_length=2, max_length=255, description="Reason for hiding entry")

class EntryCheckCreate(BaseModel):
    action: CheckAction
    comment: Optional[str] = None

class EntryResponse(BaseModel):
    id: str
    room_id: str
    category_id: Optional[str]
    created_by: Optional[str]
    entry_type: EntryType
    amount_paise: int
    description: str
    entry_date: date
    notes: Optional[str]
    status: EntryStatus
    is_deleted: bool
    deleted_reason: Optional[str]
    deleted_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    category: Optional[CategoryResponse] = None
    creator: Optional[UserResponse] = None
    receipts: List[MediaResponse] = []
    versions_count: int = 0
    checks: List[EntryCheckResponse] = []

    model_config = ConfigDict(from_attributes=True)

class BalanceSummary(BaseModel):
    opening_balance_paise: int
    total_income_paise: int
    total_expense_paise: int
    current_balance_paise: int
    this_month_income_paise: int
    this_month_expense_paise: int
    currency: str = "INR"
