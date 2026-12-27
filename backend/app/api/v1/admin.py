from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.core.deps import require_roles
from app.core.rate_limit import get_client_ip
from app.db.session import get_db
from app.models.pet import PetStatus
from app.models.qr import QRTagStatus
from app.models.recovery import FoundReportStatus
from app.models.user import User, UserRole
from app.schemas.admin import (
    AdminAnalyticsResponse,
    AdminAuditLogRead,
    AdminDashboardResponse,
    AdminFoundReportItem,
    AdminModerationActionRequest,
    AdminOrderFulfilmentUpdateRequest,
    AdminOrderItemSummary,
    AdminPetItem,
    AdminQRTagItem,
    AdminReportModerationRequest,
    ProductCreate,
    ProductRead,
    ProductUpdate,
)
from app.schemas.common import PaginatedResponse
from app.schemas.user import AdminUserDetail, AdminUserStatusUpdate
from app.services.admin_orders_service import AdminOrdersService
from app.services.admin_service import AdminService, ProductService, total_pages_for
from app.services.user_service import UserService

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get(
    "/dashboard",
    response_model=AdminDashboardResponse,
    summary="Admin overview KPIs and recent audit activity",
)
def get_admin_dashboard(
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> AdminDashboardResponse:
    return AdminService(db).get_dashboard()


@router.get(
    "/analytics",
    response_model=AdminAnalyticsResponse,
    summary="Platform recovery and engagement analytics (no revenue until payment phase)",
)
def get_admin_analytics(
    window_days: int = Query(default=14, ge=7, le=90),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> AdminAnalyticsResponse:
    return AdminService(db).get_analytics(window_days=window_days)


@router.get(
    "/users",
    response_model=PaginatedResponse[AdminUserDetail],
    summary="List platform users (ADMIN and SUPPORT)",
)
def list_users(
    search: str | None = Query(default=None, max_length=120),
    role: UserRole | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminUserDetail]:
    items, total = UserService(db).list_users_for_admin(
        search=search,
        role=role,
        is_active=is_active,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=[AdminUserDetail.model_validate(u) for u in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages_for(total, page_size),
    )


@router.get(
    "/users/{user_id}",
    response_model=AdminUserDetail,
    summary="Get user detail (ADMIN and SUPPORT)",
)
def get_user(
    user_id: UUID,
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> AdminUserDetail:
    user = UserService(db).get_user_for_admin(user_id)
    return AdminUserDetail.model_validate(user)


@router.patch(
    "/users/{user_id}/status",
    response_model=AdminUserDetail,
    summary="Suspend or reactivate a user account (ADMIN only)",
)
def update_user_status(
    user_id: UUID,
    payload: AdminUserStatusUpdate,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminUserDetail:
    updated = UserService(db).set_user_active_status(
        actor=actor,
        target_user_id=user_id,
        payload=payload,
        ip_address=get_client_ip(request),
    )
    return AdminUserDetail.model_validate(updated)


@router.get("/pets", response_model=PaginatedResponse[AdminPetItem], summary="List all pets")
def list_admin_pets(
    search: str | None = Query(default=None, max_length=120),
    pet_status: PetStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminPetItem]:
    items, total = AdminService(db).list_pets(
        search=search, status=pet_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages_for(total, page_size),
    )


@router.post("/pets/{pet_id}/archive", summary="Archive an invalid/abusive pet record (ADMIN only)")
def admin_archive_pet(
    pet_id: UUID,
    request: Request,
    payload: AdminModerationActionRequest | None = None,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    pet = AdminService(db).archive_pet(
        actor, pet_id, (payload.reason if payload else None), get_client_ip(request)
    )
    return {"id": str(pet.id), "status": pet.status.value}


@router.get(
    "/qr-tags",
    response_model=PaginatedResponse[AdminQRTagItem],
    summary="List QR tags with masked tokens",
)
def list_admin_qr_tags(
    search: str | None = Query(default=None, max_length=120),
    tag_status: QRTagStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminQRTagItem]:
    items, total = AdminService(db).list_qr_tags(
        search=search, status=tag_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages_for(total, page_size),
    )


@router.post("/qr-tags/{tag_id}/revoke", summary="Revoke a QR tag (ADMIN only)")
def admin_revoke_qr_tag(
    tag_id: UUID,
    request: Request,
    payload: AdminModerationActionRequest | None = None,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    tag = AdminService(db).revoke_qr_tag(
        actor, tag_id, (payload.reason if payload else None), get_client_ip(request)
    )
    return {"id": str(tag.id), "status": tag.status.value}


@router.get(
    "/reports",
    response_model=PaginatedResponse[AdminFoundReportItem],
    summary="List found-pet reports for moderation",
)
def list_admin_reports(
    report_status: FoundReportStatus | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminFoundReportItem]:
    items, total = AdminService(db).list_reports(
        status=report_status, page=page, page_size=page_size
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages_for(total, page_size),
    )


@router.patch("/reports/{report_id}", summary="Moderate a found-pet report status")
def admin_moderate_report(
    report_id: UUID,
    payload: AdminReportModerationRequest,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    report = AdminService(db).moderate_report(
        actor, report_id, payload.status, payload.reason, get_client_ip(request)
    )
    return {"id": str(report.id), "status": report.status.value}


@router.get(
    "/products", response_model=list[ProductRead], summary="List all products (incl. hidden)"
)
def list_admin_products(
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> list[ProductRead]:
    return [
        ProductRead.model_validate(p)
        for p in ProductService(db).list_products(include_inactive=True)
    ]


@router.post(
    "/products",
    response_model=ProductRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new catalogue product (ADMIN only)",
)
def create_admin_product(
    payload: ProductCreate,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> ProductRead:
    return ProductRead.model_validate(
        ProductService(db).create_product(actor, payload, get_client_ip(request))
    )


@router.put(
    "/products/{product_id}", response_model=ProductRead, summary="Update a product (ADMIN)"
)
def update_admin_product(
    product_id: UUID,
    payload: ProductUpdate,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> ProductRead:
    return ProductRead.model_validate(
        ProductService(db).update_product(actor, product_id, payload, get_client_ip(request))
    )


@router.delete(
    "/products/{product_id}",
    response_model=ProductRead,
    summary="Deactivate a product (ADMIN only)",
)
def delete_admin_product(
    product_id: UUID,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> ProductRead:
    return ProductRead.model_validate(
        ProductService(db).deactivate_product(actor, product_id, get_client_ip(request))
    )


@router.get(
    "/audit-logs",
    response_model=PaginatedResponse[AdminAuditLogRead],
    summary="View administrative audit logs (ADMIN only)",
)
def list_admin_audit_logs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminAuditLogRead]:
    items, total = AdminService(db).list_audit_logs(page=page, page_size=page_size)
    return PaginatedResponse(
        items=[AdminAuditLogRead.model_validate(i) for i in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages_for(total, page_size),
    )


@router.get(
    "/orders",
    response_model=PaginatedResponse[AdminOrderItemSummary],
    summary="List customer orders with payment attempts and manufacturing snapshots",
)
def list_admin_orders(
    search: str | None = Query(default=None, max_length=120),
    payment_state: str | None = Query(default=None, max_length=24),
    fulfilment_status: str | None = Query(default=None, max_length=32),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AdminOrderItemSummary]:
    items, total = AdminOrdersService(db).list_orders(
        search=search,
        payment_state=payment_state,
        fulfilment_status=fulfilment_status,
        page=page,
        page_size=page_size,
    )
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages_for(total, page_size),
    )


@router.get(
    "/orders/{order_id}",
    response_model=AdminOrderItemSummary,
    summary="Get full admin order detail including all payment attempts",
)
def get_admin_order(
    order_id: UUID,
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> AdminOrderItemSummary:
    return AdminOrdersService(db).get_order_detail(order_id)


@router.patch(
    "/orders/{order_id}/fulfilment",
    response_model=AdminOrderItemSummary,
    summary="Update order fulfilment status (ADMIN only; requires captured payment for production)",
)
def update_admin_order_fulfilment(
    order_id: UUID,
    payload: AdminOrderFulfilmentUpdateRequest,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> AdminOrderItemSummary:
    return AdminOrdersService(db).update_fulfilment(
        actor, order_id, payload, get_client_ip(request)
    )
