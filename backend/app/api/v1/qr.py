from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.qr import QRTagCreate, QRTagRead, QRTagReplaceRequest
from app.services.qr_service import QRService, load_latest_design_summaries, to_qr_read

router = APIRouter(tags=["QR Tags"])


@router.post(
    "/pets/{pet_id}/qr-tags",
    response_model=QRTagRead,
    status_code=status.HTTP_201_CREATED,
    summary="Generate a new unique QR tag for a pet",
)
def create_qr_tag(
    pet_id: UUID,
    payload: QRTagCreate | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QRTagRead:
    tag = QRService(db).create_tag(pet_id, current_user, payload or QRTagCreate())
    return to_qr_read(tag)


@router.get(
    "/pets/{pet_id}/qr-tags",
    response_model=list[QRTagRead],
    summary="List all QR tags associated with a pet",
)
def list_pet_qr_tags(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[QRTagRead]:
    tags = QRService(db).list_tags_for_pet(pet_id, current_user)
    designs_map = load_latest_design_summaries(db, [t.id for t in tags])
    return [to_qr_read(t, latest_design=designs_map.get(t.id)) for t in tags]


@router.get("/qr-tags/{tag_id}", response_model=QRTagRead, summary="Get QR tag details")
def get_qr_tag(
    tag_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QRTagRead:
    tag = QRService(db).get_tag(tag_id, current_user)
    designs_map = load_latest_design_summaries(db, [tag.id])
    return to_qr_read(tag, latest_design=designs_map.get(tag.id))


@router.get("/qr-tags/{tag_id}/download", summary="Download QR code image (PNG or SVG)")
def download_qr_tag(
    tag_id: UUID,
    fmt: str = Query(default="png", alias="format", pattern="^(png|svg|PNG|SVG)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    content, media_type, filename = QRService(db).download_tag_image(tag_id, current_user, fmt=fmt)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/qr-tags/{tag_id}/artwork", summary="Download print-ready collar tag artwork (PNG)")
def download_qr_artwork(
    tag_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    content, media_type, filename = QRService(db).download_tag_artwork(tag_id, current_user)
    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/qr-tags/{tag_id}/deactivate", response_model=QRTagRead, summary="Revoke a QR tag")
def deactivate_qr_tag(
    tag_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QRTagRead:
    tag = QRService(db).deactivate_tag(tag_id, current_user)
    return to_qr_read(tag)


@router.post(
    "/qr-tags/{tag_id}/replace",
    response_model=QRTagRead,
    status_code=status.HTTP_201_CREATED,
    summary="Issue a replacement QR tag in a single safe transaction",
)
def replace_qr_tag(
    tag_id: UUID,
    payload: QRTagReplaceRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QRTagRead:
    new_tag = QRService(db).replace_tag(tag_id, current_user, payload or QRTagReplaceRequest())
    return to_qr_read(new_tag)
