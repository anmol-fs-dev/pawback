import io
import logging
import pathlib
from dataclasses import dataclass
from typing import Protocol
from uuid import UUID, uuid4

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings
from app.core.exceptions import AppException

logger = logging.getLogger("app.storage")

ALLOWED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_DIMENSION = 1200


@dataclass(frozen=True)
class StoredObject:
    key: str
    url: str


def validate_and_process_pet_image(raw_bytes: bytes, *, max_size_mb: int = 5) -> tuple[bytes, str]:
    """Validate actual image bytes, strip EXIF/GPS metadata, resize, and encode to WebP."""
    max_bytes = max_size_mb * 1024 * 1024
    if not raw_bytes:
        raise AppException("Uploaded file is empty.", code="EMPTY_FILE", status_code=400)
    if len(raw_bytes) > max_bytes:
        raise AppException(
            f"Image file is too large. Maximum allowed size is {max_size_mb} MB.",
            code="FILE_TOO_LARGE",
            status_code=413,
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            if img.format not in ALLOWED_IMAGE_FORMATS:
                raise AppException(
                    "Unsupported image format. Please upload a JPEG, PNG, or WebP photograph.",
                    code="INVALID_IMAGE_FORMAT",
                    status_code=400,
                )
            # Apply EXIF orientation before stripping metadata.
            img = ImageOps.exif_transpose(img)
            img.load()

            if img.mode in ("RGBA", "LA", "P"):
                img = img.convert("RGBA")
                background = Image.new("RGB", img.size, (255, 255, 255))
                background.paste(img, mask=img.split()[-1])
                img = background
            elif img.mode != "RGB":
                img = img.convert("RGB")

            if max(img.size) > MAX_DIMENSION:
                img.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)

            output = io.BytesIO()
            # Re-encoding without exif= strips all camera/GPS metadata cleanly.
            img.save(output, format="WEBP", quality=82, method=4)
            return output.getvalue(), "image/webp"
    except AppException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise AppException(
            "The uploaded file could not be read as a valid image.",
            code="INVALID_IMAGE_CONTENT",
            status_code=400,
        ) from exc


class StorageProvider(Protocol):
    def upload(self, *, key: str, data: bytes, content_type: str) -> StoredObject: ...
    def delete(self, *, key: str) -> None: ...


class SupabaseStorageProvider:
    """Supabase Storage REST API client using httpx (no heavy SDK dependency).

    Uses the server-side `SUPABASE_SECRET_KEY` (never exposed to clients) so the
    storage bucket remains protected against anonymous uploads/deletes.
    """

    def __init__(self, *, url: str, secret_key: str, bucket: str) -> None:
        self.base_url = url.rstrip("/")
        self.secret_key = secret_key
        self.bucket = bucket
        self._bucket_checked = False

    def _headers(self, content_type: str | None = None) -> dict[str, str]:
        headers = {
            "Authorization": f"Bearer {self.secret_key}",
            "apikey": self.secret_key,
        }
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    def ensure_bucket_exists(self) -> None:
        if self._bucket_checked:
            return
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{self.base_url}/storage/v1/bucket/{self.bucket}",
                headers=self._headers(),
            )
            if resp.status_code == 200:
                self._bucket_checked = True
                return
            if resp.status_code in (400, 404):
                create_resp = client.post(
                    f"{self.base_url}/storage/v1/bucket",
                    headers=self._headers("application/json"),
                    json={
                        "id": self.bucket,
                        "name": self.bucket,
                        "public": True,
                        "file_size_limit": get_settings().max_photo_size_mb * 1024 * 1024,
                        "allowed_mime_types": ["image/webp", "image/jpeg", "image/png"],
                    },
                )
                if create_resp.status_code in (200, 201, 409):
                    self._bucket_checked = True
                    return
                logger.error(
                    "Failed to create Supabase bucket %s: %s %s",
                    self.bucket,
                    create_resp.status_code,
                    create_resp.text,
                )
                raise AppException(
                    "Could not initialize Supabase Storage bucket. Please check bucket settings.",
                    code="STORAGE_BUCKET_ERROR",
                    status_code=502,
                )
            logger.error("Supabase bucket check failed: %s %s", resp.status_code, resp.text)
            raise AppException(
                "Storage service returned an error. Verify SUPABASE_SECRET_KEY in backend/.env.",
                code="STORAGE_AUTH_ERROR",
                status_code=502,
            )

    def upload(self, *, key: str, data: bytes, content_type: str) -> StoredObject:
        self.ensure_bucket_exists()
        upload_url = f"{self.base_url}/storage/v1/object/{self.bucket}/{key}"
        headers = self._headers(content_type)
        headers["x-upsert"] = "true"
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(upload_url, headers=headers, content=data)
        if resp.status_code not in (200, 201):
            logger.error("Supabase upload failed (%s): %s", resp.status_code, resp.text)
            raise AppException(
                "Failed to upload pet photograph to storage. Please try again.",
                code="STORAGE_UPLOAD_FAILED",
                status_code=502,
            )
        public_url = f"{self.base_url}/storage/v1/object/public/{self.bucket}/{key}"
        return StoredObject(key=key, url=public_url)

    def delete(self, *, key: str) -> None:
        delete_url = f"{self.base_url}/storage/v1/object/{self.bucket}/{key}"
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.delete(delete_url, headers=self._headers())
            if resp.status_code not in (200, 204, 404):
                logger.warning("Supabase delete returned %s for key=%s", resp.status_code, key)
        except Exception as exc:
            logger.warning("Supabase delete failed for key=%s: %s", key, exc)


class LocalStorageProvider:
    """Local filesystem storage provider for tests and offline development."""

    def __init__(self, base_dir: str = "storage") -> None:
        self.base_dir = pathlib.Path(base_dir)
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def upload(self, *, key: str, data: bytes, content_type: str) -> StoredObject:
        target = self.base_dir / key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return StoredObject(key=key, url=f"/local-storage/{key}")

    def delete(self, *, key: str) -> None:
        target = self.base_dir / key
        if target.exists():
            target.unlink()


def get_storage_provider() -> StorageProvider:
    settings = get_settings()
    if settings.storage_provider == "supabase":
        if not settings.supabase_url or not settings.supabase_secret_key:
            raise AppException(
                "Supabase Storage is not configured. Add SUPABASE_SECRET_KEY to backend/.env.",
                code="STORAGE_NOT_CONFIGURED",
                status_code=503,
            )
        return SupabaseStorageProvider(
            url=settings.supabase_url,
            secret_key=settings.supabase_secret_key,
            bucket=settings.supabase_storage_bucket,
        )
    return LocalStorageProvider(base_dir=settings.local_storage_dir)


def build_pet_photo_key(pet_id: UUID) -> str:
    return f"pets/{pet_id}/{uuid4().hex}.webp"
