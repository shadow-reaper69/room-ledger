from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from sqlalchemy.orm import selectinload

from backend.app.database import get_db
from backend.app.config import settings
from backend.app.models.user import User
from backend.app.models.room import Room, RoomMember
from backend.app.models.media import MediaFile, MediaSource
from backend.app.schemas.media import MediaResponse
from backend.app.utils.images import process_and_save_image
from backend.app.routers.deps import get_current_user, get_room_and_membership

router = APIRouter(prefix="/api/rooms/{room_id}", tags=["media"])

def serialize_media(media: MediaFile) -> MediaResponse:
    return MediaResponse(
        id=media.id,
        room_id=media.room_id,
        uploaded_by=media.uploaded_by,
        source=media.source,
        original_filename=media.original_filename,
        mime_type=media.mime_type,
        file_size_bytes=media.file_size_bytes,
        width=media.width,
        height=media.height,
        created_at=media.created_at,
        url=f"/api/rooms/{media.room_id}/media/{media.id}",
        thumbnail_url=f"/api/rooms/{media.room_id}/media/{media.id}/thumb" if media.thumbnail_key else None
    )

@router.post("/media/upload", response_model=MediaResponse, status_code=status.HTTP_201_CREATED)
async def upload_media(
    source: MediaSource = Query(MediaSource.RECEIPT),
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    storage_key, thumb_key, mime_type, file_size, width, height = await process_and_save_image(
        file=file,
        room_id=room.id,
        prefix="rec" if source == MediaSource.RECEIPT else "chat"
    )

    media = MediaFile(
        room_id=room.id,
        uploaded_by=user.id,
        source=source,
        storage_key=storage_key,
        thumbnail_key=thumb_key,
        original_filename=file.filename,
        mime_type=mime_type,
        file_size_bytes=file_size,
        width=width,
        height=height
    )
    db.add(media)
    await db.commit()
    await db.refresh(media)

    return serialize_media(media)

@router.get("/media", response_model=List[MediaResponse])
async def list_media(
    source: Optional[MediaSource] = None,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    query = select(MediaFile).where(MediaFile.room_id == room.id)
    if source:
        query = query.where(MediaFile.source == source)

    query = query.order_by(desc(MediaFile.created_at))
    result = await db.execute(query)
    media_list = result.scalars().all()

    return [serialize_media(m) for m in media_list]

@router.get("/media/{media_id}")
async def get_media_file(
    media_id: str,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = select(MediaFile).where(
        MediaFile.id == media_id,
        MediaFile.room_id == room.id
    )
    media = (await db.execute(stmt)).scalar_one_or_none()
    if not media:
        raise HTTPException(status_code=404, detail="Media file not found in this room")

    file_path = settings.LOCAL_UPLOAD_DIR / media.storage_key
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File missing on disk")

    return FileResponse(
        path=str(file_path),
        media_type=media.mime_type,
        filename=media.original_filename or media.storage_key
    )

@router.get("/media/{media_id}/thumb")
async def get_media_thumbnail(
    media_id: str,
    room_and_member = Depends(get_room_and_membership),
    db: AsyncSession = Depends(get_db)
):
    room, member = room_and_member

    stmt = select(MediaFile).where(
        MediaFile.id == media_id,
        MediaFile.room_id == room.id
    )
    media = (await db.execute(stmt)).scalar_one_or_none()
    if not media or not media.thumbnail_key:
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    thumb_path = settings.LOCAL_UPLOAD_DIR / media.thumbnail_key
    if not thumb_path.exists():
        raise HTTPException(status_code=404, detail="Thumbnail missing on disk")

    return FileResponse(
        path=str(thumb_path),
        media_type=media.mime_type
    )
