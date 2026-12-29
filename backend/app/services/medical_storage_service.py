import hashlib
import logging
import pathlib
import re
from typing import Protocol
from uuid import UUID, uuid4

import httpx

from app.core.config import get_settings
from app.core.exceptions import AppException

logger = logging.getLogger("app.medical_storage")

MAX_MEDICAL_DOC_MB = 10
PRIVATE_MEDICAL_BUCKET = "medical-documents"
SIGNED_URL_TTL_SECONDS = 300  # 5 minutes

ALLOWED_DOC_TYPES: dict[str, tuple[str, str]] = {
    "application/pdf": (".pdf", "PDF"),
    "image/jpeg": (".jpg", "JPEG"),
    "image/png": (".png", "PNG"),
}


def sanitize_filename(raw: str | None, fallback_ext: str) -> str:
    """Strip path traversal, nulls, and unsafe characters from user-supplied filenames."""
    base = pathlib.PurePosixPath((raw or "document").replace("\\", "/")).name
    cleaned = re.sub(r"[^A-Za-z0-9._\- ]", "_", base).strip(" ._")
    if not cleaned:
        cleaned = f"medical_document{fallback_ext}"
    if not pathlib.PurePosixPath(cleaned).suffix:
        cleaned = f"{cleaned}{fallback_ext}"
    return cleaned[:160]


def validate_medical_document_bytes(
    raw_bytes: bytes,
    *,
    declared_content_type: str | None = None,
    original_filename: str | None = None,
    max_size_mb: int = MAX_MEDICAL_DOC_MB,
) -> tuple[str, str, str]:
    """Validate actual file magic bytes against PDF/JPEG/PNG; return (mime, safe_name, sha256)."""
    if not raw_bytes:
        raise AppException("Uploaded file is empty.", code="EMPTY_FILE", status_code=400)
    max_bytes = max_size_mb * 1024 * 1024
    if len(raw_bytes) > max_bytes:
        raise AppException(
            f"Document exceeds maximum allowed size of {max_size_mb} MB.",
            code="FILE_TOO_LARGE",
            status_code=413,
        )

    # Strict magic-byte sniffing — never trust Content-Type header or file extension alone!
    detected_mime: str | None = None
    if raw_bytes.startswith(b"%PDF-"):
        detected_mime = "application/pdf"
    elif raw_bytes.startswith(b"\xff\xd8\xff"):
        detected_mime = "image/jpeg"
    elif raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        detected_mime = "image/png"

    if detected_mime is None:
        raise AppException(
            "Unsupported or invalid file content. Only PDF, JPG, and PNG documents are allowed.",
            code="INVALID_DOCUMENT_TYPE",
            status_code=400,
        )

    ext, _ = ALLOWED_DOC_TYPES[detected_mime]
    safe_name = sanitize_filename(original_filename, ext)
    checksum = hashlib.sha256(raw_bytes).hexdigest()
    return detected_mime, safe_name, checksum


def build_private_document_key(pet_id: UUID, ext: str) -> str:
    return f"pets/{pet_id}/{uuid4().hex}{ext}"


class PrivateDocumentStorage(Protocol):
    def upload(self, *, key: str, data: bytes, content_type: str) -> None: ...
    def download(self, *, key: str) -> bytes: ...
    def create_signed_url(self, *, key: str, expires_in: int = SIGNED_URL_TTL_SECONDS) -> str: ...
    def delete(self, *, key: str) -> None: ...


class SupabasePrivateDocumentStorage:
    """Private Supabase Storage bucket ('medical-documents', public=False) with signed URLs."""

    def __init__(self, *, url: str, secret_key: str, bucket: str = PRIVATE_MEDICAL_BUCKET) -> None:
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

    def ensure_private_bucket(self) -> None:
        if self._bucket_checked:
            return
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(
                f"{self.base_url}/storage/v1/bucket/{self.bucket}",
                headers=self._headers(),
            )
            if resp.status_code == 200:
                if resp.json().get("public") is True:
                    # Enforce privacy — refuse to store private medical docs in a public bucket!
                    raise AppException(
                        "Medical documents bucket must be configured as private.",
                        code="STORAGE_BUCKET_NOT_PRIVATE",
                        status_code=500,
                    )
                self._bucket_checked = True
                return
            if resp.status_code in (400, 404):
                create_resp = client.post(
                    f"{self.base_url}/storage/v1/bucket",
                    headers=self._headers("application/json"),
                    json={
                        "id": self.bucket,
                        "name": self.bucket,
                        "public": False,
                        "file_size_limit": MAX_MEDICAL_DOC_MB * 1024 * 1024,
                        "allowed_mime_types": ["application/pdf", "image/jpeg", "image/png"],
                    },
                )
                if create_resp.status_code in (200, 201, 409):
                    self._bucket_checked = True
                    return
                logger.error("Private bucket create failed: %s", create_resp.status_code)
                raise AppException(
                    "Could not initialize private medical documents storage.",
                    code="STORAGE_BUCKET_ERROR",
                    status_code=502,
                )
            raise AppException(
                "Private storage service returned an error.",
                code="STORAGE_AUTH_ERROR",
                status_code=502,
            )

    def upload(self, *, key: str, data: bytes, content_type: str) -> None:
        self.ensure_private_bucket()
        url = f"{self.base_url}/storage/v1/object/{self.bucket}/{key}"
        headers = self._headers(content_type)
        headers["x-upsert"] = "false"
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, headers=headers, content=data)
        if resp.status_code not in (200, 201):
            logger.error("Private medical upload failed: status=%s", resp.status_code)
            raise AppException(
                "Failed to upload medical document securely.",
                code="STORAGE_UPLOAD_FAILED",
                status_code=502,
            )

    def download(self, *, key: str) -> bytes:
        self.ensure_private_bucket()
        url = f"{self.base_url}/storage/v1/object/{self.bucket}/{key}"
        with httpx.Client(timeout=30.0) as client:
            resp = client.get(url, headers=self._headers())
        if resp.status_code != 200:
            raise AppException(
                "Medical document could not be retrieved.",
                code="DOCUMENT_NOT_FOUND",
                status_code=404,
            )
        return resp.content

    def create_signed_url(self, *, key: str, expires_in: int = SIGNED_URL_TTL_SECONDS) -> str:
        self.ensure_private_bucket()
        url = f"{self.base_url}/storage/v1/object/sign/{self.bucket}/{key}"
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(
                url,
                headers=self._headers("application/json"),
                json={"expiresIn": expires_in},
            )
        if resp.status_code != 200:
            raise AppException(
                "Could not issue a secure document access link.",
                code="SIGNED_URL_FAILED",
                status_code=502,
            )
        signed_path = str(resp.json().get("signedURL") or resp.json().get("signedUrl") or "")
        if not signed_path:
            raise AppException(
                "Storage did not return a signed URL.",
                code="SIGNED_URL_FAILED",
                status_code=502,
            )
        if signed_path.startswith("http"):
            return signed_path
        return f"{self.base_url}/storage/v1{signed_path}"

    def delete(self, *, key: str) -> None:
        url = f"{self.base_url}/storage/v1/object/{self.bucket}/{key}"
        try:
            with httpx.Client(timeout=15.0) as client:
                client.delete(url, headers=self._headers())
        except Exception as exc:
            logger.warning("Private document delete warning: %s", exc)


class LocalPrivateDocumentStorage:
    """Private local storage for automated tests and offline development."""

    def __init__(self, base_dir: str = "storage") -> None:
        self.base_dir = pathlib.Path(base_dir) / "private_medical"
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, key: str) -> pathlib.Path:
        resolved = (self.base_dir / key).resolve()
        if not str(resolved).startswith(str(self.base_dir.resolve())):
            raise AppException("Invalid storage key.", code="INVALID_KEY", status_code=400)
        return resolved

    def upload(self, *, key: str, data: bytes, content_type: str) -> None:
        target = self._safe_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    def download(self, *, key: str) -> bytes:
        target = self._safe_path(key)
        if not target.exists():
            raise AppException(
                "Medical document not found.", code="DOCUMENT_NOT_FOUND", status_code=404
            )
        return target.read_bytes()

    def create_signed_url(self, *, key: str, expires_in: int = SIGNED_URL_TTL_SECONDS) -> str:
        # In local/test mode callers download through the authenticated FastAPI endpoint.
        return ""

    def delete(self, *, key: str) -> None:
        target = self._safe_path(key)
        if target.exists():
            target.unlink()


def get_private_document_storage() -> PrivateDocumentStorage:
    settings = get_settings()
    if settings.storage_provider == "supabase" and settings.environment != "test":
        if not settings.supabase_url or not settings.supabase_secret_key:
            raise AppException(
                "Private medical storage requires SUPABASE_SECRET_KEY in backend/.env.",
                code="STORAGE_NOT_CONFIGURED",
                status_code=503,
            )
        return SupabasePrivateDocumentStorage(
            url=settings.supabase_url,
            secret_key=settings.supabase_secret_key,
        )
    return LocalPrivateDocumentStorage(base_dir=settings.local_storage_dir)
