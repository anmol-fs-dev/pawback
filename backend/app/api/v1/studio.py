from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, require_roles
from app.core.exceptions import AppException
from app.core.rate_limit import get_client_ip
from app.db.session import get_db
from app.models.studio import TagShape
from app.models.user import User, UserRole
from app.schemas.studio import (
    CartAddRequest,
    CartItemUpdateRequest,
    CartSummaryResponse,
    CreateOrderRequest,
    CustomizationCreateRequest,
    MaterialCategorySummary,
    OrderRead,
    TagCustomizationRead,
    TagDesignCreate,
    TagDesignRead,
    TagDesignUpdate,
    TagDesignVariantCreate,
    TagDesignVariantRead,
)
from app.services.studio_service import StudioService

router = APIRouter(tags=["Tag Design Studio"])


# --- Public Catalogue & Design Gallery ---
@router.get(
    "/tag-categories",
    response_model=list[MaterialCategorySummary],
    summary="List material categories with starting prices and design counts",
)
def list_tag_categories(db: Session = Depends(get_db)) -> list[MaterialCategorySummary]:
    return StudioService(db).list_categories()


@router.get(
    "/tag-designs",
    response_model=list[TagDesignRead],
    summary="Browse active tag design templates with supported variants",
)
def list_tag_designs(
    product_slug: str | None = Query(default=None),
    product_id: UUID | None = Query(default=None),
    colour: str | None = Query(default=None),
    shape: TagShape | None = Query(default=None),
    sort: str = Query(default="featured", pattern="^(featured|price_asc|price_desc|name_asc)$"),
    db: Session = Depends(get_db),
) -> list[TagDesignRead]:
    return StudioService(db).list_designs(
        product_slug=product_slug,
        product_id=product_id,
        colour=colour,
        shape=shape,
        sort=sort,
    )


@router.get(
    "/tag-designs/{identifier}",
    response_model=TagDesignRead,
    summary="Get a single tag design by UUID or slug",
)
def get_tag_design(identifier: str, db: Session = Depends(get_db)) -> TagDesignRead:
    return StudioService(db).get_design(identifier)


# --- Owner Customizations & Manufacturing Artwork ---
@router.post(
    "/customizations",
    response_model=TagCustomizationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Save a personalized tag customization linked to a pet's permanent QR token",
)
def create_customization(
    payload: CustomizationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TagCustomizationRead:
    return StudioService(db).create_customization(current_user, payload)


@router.get(
    "/customizations",
    response_model=list[TagCustomizationRead],
    summary="List current user's saved customizations",
)
def list_my_customizations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[TagCustomizationRead]:
    return StudioService(db).list_my_customizations(current_user)


@router.get(
    "/customizations/{customization_id}",
    response_model=TagCustomizationRead,
    summary="Get a saved customization",
)
def get_customization(
    customization_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TagCustomizationRead:
    return StudioService(db).get_customization(customization_id, current_user)


@router.get(
    "/customizations/{customization_id}/artwork",
    summary="Download print-ready vector SVG manufacturing artwork",
)
def download_customization_artwork(
    customization_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    svg_bytes = StudioService(db).get_artwork_svg(customization_id, current_user)
    filename = f"pawback-artwork-{str(customization_id)[:8]}.svg"
    return Response(
        content=svg_bytes,
        media_type="image/svg+xml",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


# --- Persistent Cart ---
@router.get("/cart", response_model=CartSummaryResponse, summary="Get persistent cart summary")
def get_cart(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartSummaryResponse:
    return StudioService(db).get_cart(current_user)


@router.post("/cart/items", response_model=CartSummaryResponse, summary="Add customization to cart")
def add_cart_item(
    payload: CartAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartSummaryResponse:
    return StudioService(db).add_to_cart(current_user, payload)


@router.patch(
    "/cart/items/{item_id}",
    response_model=CartSummaryResponse,
    summary="Update cart item quantity",
)
def update_cart_item(
    item_id: UUID,
    payload: CartItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartSummaryResponse:
    return StudioService(db).update_cart_item(current_user, item_id, payload.quantity)


@router.delete(
    "/cart/items/{item_id}",
    response_model=CartSummaryResponse,
    summary="Remove item from cart",
)
def delete_cart_item(
    item_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CartSummaryResponse:
    return StudioService(db).remove_cart_item(current_user, item_id)


# --- Orders (Legacy deferred checkout retired; use /api/payments/create-order) ---
@router.post(
    "/orders",
    response_model=OrderRead,
    status_code=status.HTTP_410_GONE,
    summary="Retired legacy deferred order endpoint (use /api/payments/create-order)",
)
def create_order(
    _payload: CreateOrderRequest,
    _current_user: User = Depends(get_current_user),
) -> OrderRead:
    raise AppException(
        "Direct unpaid order creation is disabled. Please complete checkout via "
        "POST /api/payments/create-order.",
        code="CHECKOUT_MOVED_TO_PAYMENTS",
        status_code=status.HTTP_410_GONE,
    )


@router.get("/orders", response_model=list[OrderRead], summary="List owner's orders")
def list_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OrderRead]:
    return [OrderRead.model_validate(o) for o in StudioService(db).list_orders(current_user)]


@router.get("/orders/{order_id}", response_model=OrderRead, summary="Get order detail")
def get_order(
    order_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderRead:
    return OrderRead.model_validate(StudioService(db).get_order(order_id, current_user))


# --- Admin Design Management ---
@router.get(
    "/admin/tag-designs",
    response_model=list[TagDesignRead],
    summary="List all tag designs including inactive (ADMIN/SUPPORT)",
)
def admin_list_designs(
    _actor: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPPORT)),
    db: Session = Depends(get_db),
) -> list[TagDesignRead]:
    return StudioService(db).list_designs(include_inactive=True)


@router.post(
    "/admin/tag-designs",
    response_model=TagDesignRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new tag design template (ADMIN only)",
)
def admin_create_design(
    payload: TagDesignCreate,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> TagDesignRead:
    return StudioService(db).admin_create_design(actor, payload, get_client_ip(request))


@router.put(
    "/admin/tag-designs/{design_id}",
    response_model=TagDesignRead,
    summary="Update a tag design template (ADMIN only)",
)
def admin_update_design(
    design_id: UUID,
    payload: TagDesignUpdate,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> TagDesignRead:
    return StudioService(db).admin_update_design(actor, design_id, payload, get_client_ip(request))


@router.post(
    "/admin/tag-designs/{design_id}/variants",
    response_model=TagDesignVariantRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add a supported variant to a tag design (ADMIN only)",
)
def admin_add_variant(
    design_id: UUID,
    payload: TagDesignVariantCreate,
    request: Request,
    actor: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> TagDesignVariantRead:
    return StudioService(db).admin_add_variant(actor, design_id, payload, get_client_ip(request))
