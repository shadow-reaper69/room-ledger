import io
import os
import secrets
from pathlib import Path
from typing import Tuple, Optional
from PIL import Image, ImageOps
from fastapi import HTTPException, UploadFile, status
from backend.app.config import settings

ALLOWED_MIME_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
}

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
MAX_IMAGE_DIMENSION = 2560
THUMBNAIL_MAX_DIMENSION = 400

async def process_and_save_image(
    file: UploadFile,
    room_id: str,
    prefix: str = "media"
) -> Tuple[str, str, str, int, int, int]:
    """
    Validates, strips EXIF metadata (especially GPS location),
    generates a thumbnail, and saves to storage.
    Returns: (storage_key, thumbnail_key, mime_type, file_size, width, height)
    """
    contents = await file.read()
    file_size = len(contents)

    if file_size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds maximum allowed size (10MB)"
        )

    # Validate image using Pillow
    try:
        image = Image.open(io.BytesIO(contents))
        image_format = image.format
        if not image_format:
            raise ValueError("Unknown format")
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is not a valid or supported image"
        )

    # Re-orient based on EXIF before stripping metadata
    try:
        image = ImageOps.exif_transpose(image)
    except Exception:
        pass

    # Normalize mode for WebP/JPEG saving
    if image.mode in ("RGBA", "LA") and image_format in ("JPEG",):
        background = Image.new("RGB", image.size, (255, 255, 255))
        background.paste(image, mask=image.split()[-1])
        image = background
    elif image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGB")

    width, height = image.size

    # Resize main image if larger than MAX_IMAGE_DIMENSION
    if width > MAX_IMAGE_DIMENSION or height > MAX_IMAGE_DIMENSION:
        image.thumbnail((MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION), Image.Resampling.LANCZOS)
        width, height = image.size

    # Generate random unique storage keys
    random_id = secrets.token_hex(16)
    main_filename = f"{room_id}_{prefix}_{random_id}.webp"
    thumb_filename = f"{room_id}_{prefix}_{random_id}_thumb.webp"

    main_path = settings.LOCAL_UPLOAD_DIR / main_filename
    thumb_path = settings.LOCAL_UPLOAD_DIR / thumb_filename

    # Save main stripped image without EXIF as WebP
    main_buffer = io.BytesIO()
    image.save(main_buffer, format="WEBP", quality=85, optimize=True)
    main_bytes = main_buffer.getvalue()

    with open(main_path, "wb") as f:
        f.write(main_bytes)

    # Create and save thumbnail
    thumb_image = image.copy()
    thumb_image.thumbnail((THUMBNAIL_MAX_DIMENSION, THUMBNAIL_MAX_DIMENSION), Image.Resampling.LANCZOS)
    thumb_buffer = io.BytesIO()
    thumb_image.save(thumb_buffer, format="WEBP", quality=75, optimize=True)
    thumb_bytes = thumb_buffer.getvalue()

    with open(thumb_path, "wb") as f:
        f.write(thumb_bytes)

    return (
        main_filename,
        thumb_filename,
        "image/webp",
        len(main_bytes),
        width,
        height
    )
