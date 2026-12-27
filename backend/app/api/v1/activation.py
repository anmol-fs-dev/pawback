from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.core.rate_limit import get_client_ip, rate_limit_dependency
from app.db.session import get_db
from app.models.qr import QRTagStatus
from app.models.user import User, UserRole
from app.schemas.activation import (
    ActivateTagRequest,
    ActivateTagResponse,
    AdminQRInventoryItem,
    AdminQRTagStateUpdateRequest,
    ClaimVerifyRequest,
    ClaimVerifyResponse,
    OwnerTagSummary,
    RetailBatchAllocateRequest,
    RetailBatchCreateRequest,
    RetailBatchRead,
)
from app.schemas.common import PaginatedResponse
from app.services.activation_service import ActivationService, calc_total_pages

router = APIRouter(tags=["Tag Activation & Retail Batches"])


@router.post(
    "/activation/verify",
    response_model=ClaimVerifyResponse,
    dependencies=[Depends(rate_limit_dependency("activation_verify", limit=10, window_seconds=60))],
    summary="Verify a concealed claim code and issue a short-lived activation session token",
)
def verify_claim_code(
    payload: ClaimVerifyRequest,
    db: Session = Depends(get_db),
) -> ClaimVerifyResponse:
    return ActivationService(db).verify_claim_credentials(payload)


@router.post(
    "/activation/claim",
    response_model=ActivateTagResponse,
    dependencies=[Depends(rate_limit_dependency("activation_claim", limit=10, window_seconds=60))],
    summary="Atomically activate an unclaimed tag and link it to a pet profile",
)
def activate_tag(
    payload: ActivateTagRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActivateTagResponse:
    return ActivationService(db).activate_tag(current_user, payload)


@router.get(
    "/my-tags",
    response_model=list[OwnerTagSummary],
    summary="List all active and unclaimed Pawback tags owned by the current user",
)
def list_my_tags(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OwnerTagSummary]:
    return ActivationService(db).list_owner_tags(current_user)


@router.get(
    "/admin/qr-inventory",
    response_model=PaginatedResponse[AdminQRInventoryItem],
    summary="List pre-minted and active QR tag inventory (no claim codes exposed)",
)
def list_admin_qr_inventory(
    search: str | None = Query(default=None, max_length=120),
    tag_status: QRTagStatus | None = Query(default=None, alias="status"),
    inventory_status: str | None = Query(default=None, max_length=24),
    sales_channel: str | None = Query(default=None, max_length=24),
    batch_id: UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminQRInventoryItem]:
    items, total = ActivationService(db).list_inventory(
        search=search,
        status=tag_status,
        inventory_status=inventory_status,
        sales_channel=sales_channel,
        batch_id=batch_id,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=calc_total_pages(total, page_size),
    )


@router.patch(
    "/admin/qr-inventory/{tag_id}",
    response_model=AdminQRInventoryItem,
    summary="Update activation or inventory state of a QR tag (ADMIN only)",
)
def update_admin_qr_inventory_tag(
    tag_id: UUID,
    payload: AdminQRTagStateUpdateRequest,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminQRInventoryItem:
    return ActivationService(db).update_tag_state(actor, tag_id, payload, get_client_ip(request))


@router.get(
    "/admin/retail-batches",
    response_model=list[RetailBatchRead],
    summary="List retail & partner pre-minted batches with activation counts",
)
def list_admin_retail_batches(
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> list[RetailBatchRead]:
    return ActivationService(db).list_batches()


@router.post(
    "/admin/retail-batches/generate",
    status_code=status.HTTP_201_CREATED,
    summary="Generate a pre-minted retail batch and download one-time print pack ZIP",
)
def generate_admin_retail_batch(
    payload: RetailBatchCreateRequest,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> Response:
    zip_bytes, filename = ActivationService(db).generate_retail_batch_zip(
        actor, payload, get_client_ip(request)
    )
    return Response(
        content=zip_bytes,
        status_code=status.HTTP_201_CREATED,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/admin/retail-batches/{batch_id}/allocate",
    response_model=RetailBatchRead,
    summary="Allocate an existing batch to a retail/vet/rescue partner (ADMIN only)",
)
def allocate_admin_retail_batch(
    batch_id: UUID,
    payload: RetailBatchAllocateRequest,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> RetailBatchRead:
    return ActivationService(db).allocate_batch(actor, batch_id, payload, get_client_ip(request))
