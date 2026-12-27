from datetime import UTC, datetime
from html import escape
from typing import Any
from uuid import UUID, uuid4

import qrcode
from qrcode.constants import ERROR_CORRECT_H
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.exceptions import AppException, ConflictError, ForbiddenError, NotFoundError
from app.models.audit import AdminAuditLog
from app.models.pet import Pet, PetStatus
from app.models.product import Product
from app.models.qr import QRInventoryStatus, QRSalesChannel, QRTag, QRTagStatus
from app.models.studio import (
    CartItem,
    CustomizationStatus,
    FulfilmentStatus,
    Order,
    OrderItem,
    OrderStatus,
    PaymentState,
    PaymentStatus,
    TagCustomization,
    TagDesign,
    TagDesignVariant,
    TagShape,
)
from app.models.user import User, UserRole
from app.schemas.qr import QRTagCreate
from app.schemas.studio import (
    CartAddRequest,
    CartItemRead,
    CartSummaryResponse,
    CreateOrderRequest,
    CustomizationCreateRequest,
    MaterialCategorySummary,
    TagCustomizationRead,
    TagDesignCreate,
    TagDesignRead,
    TagDesignUpdate,
    TagDesignVariantCreate,
    TagDesignVariantRead,
)
from app.services.activation_service import mint_unclaimed_tag
from app.services.qr_service import QRService, build_public_qr_url, mask_token


def _get_allowed_qr_placements(design: TagDesign) -> list[str]:
    cfg = design.template_configuration or {}
    if cfg.get("qr_placements"):
        return [str(p).lower() for p in cfg["qr_placements"]]
    slug = (design.product.slug or "").lower()
    supports_two_sided = bool(cfg.get("supports_two_sided") or "steel" in slug or "metal" in slug)
    return ["center", "bottom", "back"] if supports_two_sided else ["center", "bottom"]


def _design_to_read(design: TagDesign) -> TagDesignRead:
    product: Product = design.product
    available_variants = [v for v in design.variants if v.is_available]
    min_extra = min((v.additional_price_paise for v in available_variants), default=0)
    enriched_cfg = dict(design.template_configuration or {})
    placements = _get_allowed_qr_placements(design)
    enriched_cfg["qr_placements"] = placements
    enriched_cfg["supports_two_sided"] = "back" in placements
    return TagDesignRead(
        id=design.id,
        product_id=product.id,
        product_slug=product.slug,
        product_name=product.name,
        product_material=product.material,
        base_price_paise=product.price_paise,
        starting_price_paise=product.price_paise + min_extra,
        slug=design.slug,
        name=design.name,
        description=design.description,
        base_shape=design.base_shape,
        preview_image_url=design.preview_image_url or product.image_url,
        template_configuration=enriched_cfg,
        is_active=design.is_active,
        display_order=design.display_order,
        manufacturing_info=product.manufacturing_info,
        dimensions=product.dimensions,
        stock_quantity=product.stock_quantity,
        variants=[TagDesignVariantRead.model_validate(v) for v in design.variants],
        created_at=design.created_at,
        updated_at=design.updated_at,
    )


def _customization_to_read(c: TagCustomization) -> TagCustomizationRead:
    design: TagDesign = c.design
    product: Product = design.product
    pet: Pet | None = c.pet
    qr_tag: QRTag = c.qr_tag
    setup_mode = str((c.customization_data or {}).get("setup_mode", "NOW"))
    return TagCustomizationRead(
        id=c.id,
        pet_id=pet.id if pet else None,
        pet_name=pet.name if pet else None,
        setup_mode=setup_mode,
        qr_tag_id=qr_tag.id,
        qr_serial_number=qr_tag.serial_number,
        qr_public_token=qr_tag.public_token,
        qr_public_url=build_public_qr_url(qr_tag.public_token),
        design_id=design.id,
        design_name=design.name,
        product_id=product.id,
        product_name=product.name,
        product_material=product.material,
        variant_id=c.variant_id,
        customization_data=c.customization_data,
        unit_price_paise=c.unit_price_paise,
        preview_url=c.preview_url,
        artwork_url=f"/api/v1/customizations/{c.id}/artwork",
        status=c.status,
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


def _build_qr_svg_modules(url: str, *, box_size: float = 4.0, quiet: int = 4) -> tuple[str, float]:
    """Generate pure SVG rects for a crisp Level-H QR matrix with exact quiet zone."""
    qr = qrcode.QRCode(version=None, error_correction=ERROR_CORRECT_H, box_size=1, border=quiet)
    qr.add_data(url)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    size = len(matrix) * box_size
    rects: list[str] = []
    for r_idx, row in enumerate(matrix):
        for c_idx, cell in enumerate(row):
            if cell:
                rects.append(
                    f'<rect x="{c_idx * box_size:.2f}" y="{r_idx * box_size:.2f}" '
                    f'width="{box_size:.2f}" height="{box_size:.2f}" />'
                )
    return "".join(rects), size


def generate_manufacturing_artwork_svg(customization: TagCustomization) -> bytes:
    """Produce a print-ready vector SVG tailored to shape, colour, typography & QR token."""
    data = customization.customization_data or {}
    design: TagDesign = customization.design
    product: Product = design.product
    qr_url = build_public_qr_url(customization.qr_tag.public_token)

    shape = str(data.get("shape", design.base_shape.value)).upper()
    colour_hex = str(data.get("colour_hex", "#174C3C"))
    finish = str(data.get("finish", "Matte"))
    fallback_name = customization.pet.name if customization.pet else "PAWBACK"
    pet_name = escape(str(data.get("pet_name_display", fallback_name)))
    font = escape(str(data.get("font", "Manrope")))
    decoration = str(data.get("decoration", "none")).lower()
    phone_print = escape(str(data.get("owner_phone_print") or ""))
    short_msg = escape(str(data.get("short_message") or ""))

    # Determine accessible text contrast on tag body
    hex_clean = colour_hex.lstrip("#")
    if len(hex_clean) == 6:
        r, g, b = int(hex_clean[0:2], 16), int(hex_clean[2:4], 16), int(hex_clean[4:6], 16)
        luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    else:
        luminance = 0.5
    ink = "#1D2421" if luminance > 0.58 else "#FFFFFF"

    # Shape SVG outline (cut line with bleed margin)
    shape_paths = {
        "ROUND": '<circle cx="200" cy="215" r="165" />',
        "HEXAGON": '<polygon points="200,52 342,133 342,297 200,378 58,297 58,133" />',
        "SHIELD": (
            '<path d="M200 50 L338 92 L338 225 C338 300 278 355 200 385 '
            'C122 355 62 300 62 225 L62 92 Z" />'
        ),
        "BONE": (
            '<path d="M98 118 C62 118 35 145 35 178 C35 196 44 212 58 222 '
            "C44 232 35 248 35 266 C35 299 62 326 98 326 C125 326 149 308 156 283 "
            "L244 283 C251 308 275 326 302 326 C338 326 365 299 365 266 "
            "C365 248 356 232 342 222 C356 212 365 196 365 178 "
            "C365 145 338 118 302 118 C275 118 251 136 244 161 L156 161 "
            'C149 136 125 118 98 118 Z" />'
        ),
        "PAW": (
            "<g>"
            '<ellipse cx="200" cy="245" rx="115" ry="96" />'
            '<circle cx="96" cy="148" r="36" />'
            '<circle cx="164" cy="96" r="38" />'
            '<circle cx="236" cy="96" r="38" />'
            '<circle cx="304" cy="148" r="36" />'
            "</g>"
        ),
        "MILITARY": '<rect x="65" y="100" width="270" height="230" rx="34" />',
    }
    cut_shape = shape_paths.get(shape, shape_paths["ROUND"])

    qr_placement = str(data.get("qr_placement", "center")).lower()
    qr_rects, qr_size = _build_qr_svg_modules(qr_url, box_size=1.0, quiet=4)
    target_qr = 136 if shape not in ("BONE",) else 108
    if qr_placement == "bottom":
        qr_y = 186 if shape not in ("BONE",) else 182
        name_y = 148 if shape not in ("BONE",) else 150
    else:
        qr_y = 148 if shape not in ("BONE",) else 168
        name_y = 128 if shape not in ("BONE",) else 148
    qr_x = (400 - target_qr) / 2
    scale = target_qr / qr_size

    deco_glyph = {"paw": "🐾", "heart": "♥", "bone": "🦴", "star": "★"}.get(decoration, "")
    dims = escape(
        str(
            (design.template_configuration or {}).get(
                "dimensions_mm", product.dimensions or "35 mm"
            )
        )
    )

    sub_lines = ""
    if phone_print:
        sub_lines += (
            f'<text x="200" y="{qr_y + target_qr + 40:.1f}" text-anchor="middle" '
            f'fill="{ink}" font-family="{font}, sans-serif" font-size="13" font-weight="600">'
            f"{phone_print}</text>"
        )
    if short_msg:
        sub_lines += (
            f'<text x="200" y="{qr_y + target_qr + (56 if phone_print else 40):.1f}" '
            f'text-anchor="middle" fill="{ink}" font-family="{font}, sans-serif" '
            f'font-size="11" opacity="0.9">{short_msg}</text>'
        )

    masked_qr = mask_token(customization.qr_tag.public_token)
    hole_y = 80 if shape != "BONE" else 182
    placement_label = qr_placement.upper()
    deco_svg = (
        f'<text x="200" y="{qr_y + target_qr + 22:.1f}" '
        f'text-anchor="middle" fill="{ink}" font-size="14">{deco_glyph}</text>'
        if deco_glyph
        else ""
    )

    svg = f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 440" width="400mm" height="440mm">
  <title>Pawback Production Artwork — {escape(design.name)} ({escape(product.material)})</title>
  <desc>
    Shape={shape}; Finish={escape(finish)}; QR={placement_label};
    Dimensions={dims}; Token={masked_qr}
  </desc>
  <!-- Die-cut & fill layer -->
  <g fill="{escape(colour_hex)}" stroke="#0F2C22" stroke-width="2">
    {cut_shape}
  </g>
  <!-- Collar ring hole safe guide -->
  <circle cx="200" cy="{hole_y}" r="9" fill="#FFFFFF" stroke="#8A9690" stroke-width="1.5" />
  <!-- Pet Name -->
  <text x="200" y="{name_y}" text-anchor="middle" fill="{ink}"
        font-family="{font}, sans-serif" font-size="22" font-weight="800" letter-spacing="0.04em">
    {pet_name.upper()}
  </text>
  <!-- Unobstructed Level-H QR panel preserving full 4-module white quiet zone -->
  <rect x="{qr_x:.2f}" y="{qr_y:.2f}" width="{target_qr:.2f}"
        height="{target_qr:.2f}" rx="8" fill="#FFFFFF" />
  <g transform="translate({qr_x:.2f},{qr_y:.2f}) scale({scale:.5f})" fill="#000000">
    {qr_rects}
  </g>
  <!-- Optional decorative mark outside QR quiet zone -->
  {deco_svg}
  {sub_lines}
  <!-- Production footer metadata (outside cut line) -->
  <text x="200" y="424" text-anchor="middle" fill="#6B756F"
        font-family="Inter, sans-serif" font-size="9">
    PAWBACK PROD • {escape(product.material)} • {shape} • {escape(finish)}
    • QR-{placement_label} • {dims} • {masked_qr}
  </text>
</svg>
"""
    return svg.encode("utf-8")


class StudioService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.settings = get_settings()

    def list_categories(self) -> list[MaterialCategorySummary]:
        products = list(
            self.db.scalars(
                select(Product)
                .where(Product.is_active.is_(True))
                .order_by(Product.display_order.asc(), Product.created_at.asc())
            ).all()
        )
        designs = list(
            self.db.scalars(
                select(TagDesign)
                .where(TagDesign.is_active.is_(True))
                .options(selectinload(TagDesign.variants))
            ).all()
        )
        by_product: dict[UUID, list[TagDesign]] = {}
        for d in designs:
            by_product.setdefault(d.product_id, []).append(d)

        results: list[MaterialCategorySummary] = []
        for p in products:
            p_designs = by_product.get(p.id, [])
            finishes: set[str] = set()
            shapes: set[TagShape] = set()
            min_extra: int | None = None
            for d in p_designs:
                shapes.add(d.base_shape)
                for v in d.variants:
                    if not v.is_available:
                        continue
                    finishes.add(v.finish)
                    shapes.add(v.shape)
                    if min_extra is None or v.additional_price_paise < min_extra:
                        min_extra = v.additional_price_paise
            results.append(
                MaterialCategorySummary(
                    product_id=p.id,
                    slug=p.slug,
                    name=p.name,
                    material=p.material,
                    description=p.description,
                    image_url=p.image_url,
                    dimensions=p.dimensions,
                    manufacturing_info=p.manufacturing_info,
                    stock_quantity=p.stock_quantity,
                    starting_price_paise=p.price_paise + (min_extra or 0),
                    design_count=len(p_designs),
                    available_finishes=sorted(finishes),
                    available_shapes=sorted(shapes, key=lambda s: s.value),
                )
            )
        return results

    def list_designs(
        self,
        *,
        product_slug: str | None = None,
        product_id: UUID | None = None,
        colour: str | None = None,
        shape: TagShape | None = None,
        sort: str = "featured",
        include_inactive: bool = False,
    ) -> list[TagDesignRead]:
        stmt = (
            select(TagDesign)
            .join(Product, TagDesign.product_id == Product.id)
            .options(selectinload(TagDesign.product), selectinload(TagDesign.variants))
        )
        if not include_inactive:
            stmt = stmt.where(TagDesign.is_active.is_(True), Product.is_active.is_(True))
        if product_slug:
            stmt = stmt.where(Product.slug == product_slug)
        if product_id:
            stmt = stmt.where(TagDesign.product_id == product_id)
        if shape:
            stmt = stmt.where(TagDesign.base_shape == shape)

        stmt = stmt.order_by(TagDesign.display_order.asc(), TagDesign.created_at.asc())
        designs = list(self.db.scalars(stmt).all())

        if colour:
            c_low = colour.strip().lower()
            designs = [
                d
                for d in designs
                if any(v.is_available and v.colour.lower() == c_low for v in d.variants)
            ]

        reads = [_design_to_read(d) for d in designs]
        if sort == "price_asc":
            reads.sort(key=lambda x: x.starting_price_paise)
        elif sort == "price_desc":
            reads.sort(key=lambda x: x.starting_price_paise, reverse=True)
        elif sort == "name_asc":
            reads.sort(key=lambda x: x.name.lower())
        return reads

    def get_design(self, identifier: str, *, include_inactive: bool = False) -> TagDesignRead:
        stmt = select(TagDesign).options(
            selectinload(TagDesign.product), selectinload(TagDesign.variants)
        )
        try:
            uid = UUID(identifier)
            stmt = stmt.where(TagDesign.id == uid)
        except ValueError:
            stmt = stmt.where(TagDesign.slug == identifier)
        design = self.db.scalar(stmt)
        if design is None or (not include_inactive and not design.is_active):
            raise NotFoundError("Tag design not found.", code="DESIGN_NOT_FOUND")
        return _design_to_read(design)

    def _get_or_create_pet_qr_tag(
        self,
        pet: Pet,
        owner: User,
        requested_qr_id: UUID | None,
        tag_label: str | None = None,
    ) -> QRTag:
        if requested_qr_id is not None:
            tag = self.db.get(QRTag, requested_qr_id)
            if tag is None or tag.pet_id != pet.id or tag.status != QRTagStatus.ACTIVE:
                raise AppException(
                    "Selected QR tag is invalid or has been revoked.",
                    code="INVALID_QR_TAG",
                    status_code=400,
                )
            return tag

        existing = self.db.scalar(
            select(QRTag)
            .where(QRTag.pet_id == pet.id, QRTag.status == QRTagStatus.ACTIVE)
            .order_by(QRTag.created_at.desc())
        )
        if existing is not None:
            return existing

        # Reserve/create using the existing QR management workflow (no duplicate token logic).
        clean_label = (tag_label or "").strip() or "Collar QR Tag"
        return QRService(self.db).create_tag(pet.id, owner, QRTagCreate(label=clean_label))

    def create_customization(
        self, user: User, payload: CustomizationCreateRequest
    ) -> TagCustomizationRead:
        setup_mode = payload.setup_mode or "NOW"
        pet: Pet | None = None
        if setup_mode == "NOW":
            if payload.pet_id is None:
                raise AppException(
                    "Please select a pet profile or choose Set Up Later / Gift.",
                    code="PET_REQUIRED",
                    status_code=400,
                )
            pet = self.db.get(Pet, payload.pet_id)
            if pet is None or (pet.owner_id != user.id and user.role != UserRole.ADMIN):
                raise ForbiddenError("Please select one of your own registered pets.")
            if pet.status == PetStatus.ARCHIVED:
                raise AppException(
                    "Cannot design a tag for an archived pet.", code="PET_ARCHIVED", status_code=400
                )

        design = self.db.scalar(
            select(TagDesign)
            .options(selectinload(TagDesign.product), selectinload(TagDesign.variants))
            .where(TagDesign.id == payload.design_id, TagDesign.is_active.is_(True))
        )
        if design is None:
            raise NotFoundError("Selected design is unavailable.", code="DESIGN_NOT_FOUND")

        # Validate exact manufacturer-supported variant combination!
        matching_variant: TagDesignVariant | None = None
        for v in design.variants:
            if (
                v.is_available
                and v.shape == payload.shape
                and v.colour.lower() == payload.colour.lower()
                and v.finish.lower() == payload.finish.lower()
            ):
                matching_variant = v
                break
        if matching_variant is None:
            raise AppException(
                "This colour, finish, and shape combination is not available for this design.",
                code="UNSUPPORTED_VARIANT",
                status_code=400,
            )

        cfg = design.template_configuration or {}
        max_len = int(cfg.get("max_name_length", 18))
        if len(payload.pet_name_display) > max_len:
            raise AppException(
                f"Displayed pet name must be {max_len} characters or fewer for this tag size.",
                code="NAME_TOO_LONG",
                status_code=400,
            )
        allowed_fonts = [str(f) for f in cfg.get("fonts", ["Manrope", "Inter"])]
        if payload.font not in allowed_fonts:
            raise AppException(
                "Selected font is not supported for this design.",
                code="UNSUPPORTED_FONT",
                status_code=400,
            )
        allowed_deco = [str(d) for d in cfg.get("decorations", ["none"])]
        if payload.decoration not in allowed_deco:
            raise AppException(
                "Selected decorative icon is not supported.",
                code="UNSUPPORTED_DECORATION",
                status_code=400,
            )

        phone_print = (payload.owner_phone_print or "").strip() or None
        # Never embed buyer phone number on gift tags.
        if setup_mode == "GIFT":
            phone_print = None
        if phone_print and not cfg.get("supports_phone", False):
            raise AppException(
                "This tag size does not support printing a phone number.",
                code="PHONE_NOT_SUPPORTED",
                status_code=400,
            )

        short_msg = (payload.short_message or "").strip() or None
        if short_msg and not cfg.get("supports_message", False):
            raise AppException(
                "This tag size does not support printing a custom message.",
                code="MESSAGE_NOT_SUPPORTED",
                status_code=400,
            )

        allowed_placements = _get_allowed_qr_placements(design)
        requested_placement = (payload.qr_placement or "center").lower()
        if requested_placement not in allowed_placements:
            raise AppException(
                "Selected QR placement is not supported for this material/design.",
                code="UNSUPPORTED_QR_PLACEMENT",
                status_code=400,
            )

        if setup_mode == "NOW":
            assert pet is not None
            qr_tag = self._get_or_create_pet_qr_tag(
                pet, user, payload.qr_tag_id, tag_label=payload.tag_label
            )
        elif setup_mode == "LATER":
            qr_tag, _ = mint_unclaimed_tag(
                self.db,
                sales_channel=QRSalesChannel.ONLINE_LATER.value,
                inventory_status=QRInventoryStatus.AVAILABLE.value,
                owner_user_id=user.id,
                design_id=design.id,
                label=(payload.tag_label or "").strip() or f"{payload.pet_name_display} Tag",
                with_claim_code=True,
            )
        else:
            # GIFT: keep strictly unowned & unclaimed so buyer contact details never leak.
            qr_tag, _ = mint_unclaimed_tag(
                self.db,
                sales_channel=QRSalesChannel.GIFT.value,
                inventory_status=QRInventoryStatus.AVAILABLE.value,
                owner_user_id=None,
                design_id=design.id,
                label=(payload.tag_label or "").strip() or "Gift Pawback Tag",
                with_claim_code=True,
            )

        unit_price_paise = design.product.price_paise + matching_variant.additional_price_paise

        customization = TagCustomization(
            user_id=user.id,
            pet_id=pet.id if pet else None,
            qr_tag_id=qr_tag.id,
            design_id=design.id,
            variant_id=matching_variant.id,
            customization_data={
                "setup_mode": setup_mode,
                "serial_number": qr_tag.serial_number,
                "shape": matching_variant.shape.value,
                "colour": matching_variant.colour,
                "colour_hex": matching_variant.colour_hex,
                "finish": matching_variant.finish,
                "pet_name_display": payload.pet_name_display,
                "font": payload.font,
                "decoration": payload.decoration,
                "owner_phone_print": phone_print,
                "short_message": short_msg,
                "dimensions_mm": cfg.get("dimensions_mm", design.product.dimensions),
                "bleed_mm": cfg.get("bleed_mm", 1.5),
                "qr_placement": requested_placement,
            },
            unit_price_paise=unit_price_paise,
            status=CustomizationStatus.DRAFT,
        )
        self.db.add(customization)
        self.db.commit()
        return self.get_customization(customization.id, user)

    def get_customization(self, customization_id: UUID, actor: User) -> TagCustomizationRead:
        c = self._load_customization(customization_id, actor)
        return _customization_to_read(c)

    def _load_customization(self, customization_id: UUID, actor: User) -> TagCustomization:
        c = self.db.scalar(
            select(TagCustomization)
            .where(TagCustomization.id == customization_id)
            .options(
                selectinload(TagCustomization.design).selectinload(TagDesign.product),
                selectinload(TagCustomization.pet),
                selectinload(TagCustomization.qr_tag),
            )
        )
        if c is None:
            raise NotFoundError("Customization not found.", code="CUSTOMIZATION_NOT_FOUND")
        if c.user_id != actor.id and actor.role not in (UserRole.ADMIN, UserRole.SUPPORT):
            raise ForbiddenError("You do not have permission to access this customization.")
        return c

    def list_my_customizations(self, user: User) -> list[TagCustomizationRead]:
        rows = list(
            self.db.scalars(
                select(TagCustomization)
                .where(TagCustomization.user_id == user.id)
                .options(
                    selectinload(TagCustomization.design).selectinload(TagDesign.product),
                    selectinload(TagCustomization.pet),
                    selectinload(TagCustomization.qr_tag),
                )
                .order_by(TagCustomization.updated_at.desc())
                .limit(30)
            ).all()
        )
        return [_customization_to_read(c) for c in rows]

    def get_artwork_svg(self, customization_id: UUID, actor: User) -> bytes:
        c = self._load_customization(customization_id, actor)
        if actor.role not in (UserRole.ADMIN, UserRole.SUPPORT):
            has_paid_order = (
                self.db.scalar(
                    select(OrderItem.id)
                    .join(Order, Order.id == OrderItem.order_id)
                    .where(
                        OrderItem.customization_id == c.id,
                        Order.owner_id == actor.id,
                        Order.payment_state == PaymentState.CAPTURED.value,
                        Order.payment_status == PaymentStatus.PAID,
                    )
                    .limit(1)
                )
                is not None
            )
            if not has_paid_order:
                raise ForbiddenError(
                    "Print-ready SVG artwork is available after payment is completed.",
                    code="ARTWORK_LOCKED",
                )
        return generate_manufacturing_artwork_svg(c)

    def _compute_cart_totals(self, items: list[CartItemRead]) -> tuple[int, int, int, int]:
        subtotal = sum(i.line_total_paise for i in items)
        if subtotal == 0:
            return 0, 0, 0, 0
        shipping = (
            0
            if subtotal >= self.settings.free_shipping_threshold_paise
            else self.settings.default_shipping_paise
        )
        tax = round(subtotal * self.settings.tax_rate_bps / 10_000)
        return subtotal, shipping, tax, subtotal + shipping + tax

    def get_cart(self, user: User) -> CartSummaryResponse:
        rows = list(
            self.db.scalars(
                select(CartItem)
                .where(CartItem.user_id == user.id)
                .options(
                    selectinload(CartItem.customization)
                    .selectinload(TagCustomization.design)
                    .selectinload(TagDesign.product),
                    selectinload(CartItem.customization).selectinload(TagCustomization.pet),
                    selectinload(CartItem.customization).selectinload(TagCustomization.qr_tag),
                )
                .order_by(CartItem.created_at.desc())
            ).all()
        )
        reads = [
            CartItemRead(
                id=row.id,
                quantity=row.quantity,
                line_total_paise=row.quantity * row.customization.unit_price_paise,
                customization=_customization_to_read(row.customization),
            )
            for row in rows
        ]
        subtotal, shipping, tax, total = self._compute_cart_totals(reads)
        return CartSummaryResponse(
            items=reads,
            item_count=sum(r.quantity for r in reads),
            subtotal_paise=subtotal,
            shipping_paise=shipping,
            free_shipping_threshold_paise=self.settings.free_shipping_threshold_paise,
            tax_paise=tax,
            total_paise=total,
            manufacturing_lead_time_text=self.settings.manufacturing_lead_time_text,
        )

    def add_to_cart(self, user: User, payload: CartAddRequest) -> CartSummaryResponse:
        c = self._load_customization(payload.customization_id, user)
        if c.user_id != user.id:
            raise ForbiddenError("You can only add your own customized tags to your cart.")
        existing = self.db.scalar(
            select(CartItem).where(
                CartItem.user_id == user.id,
                CartItem.customization_id == c.id,
            )
        )
        if existing:
            existing.quantity = min(20, existing.quantity + payload.quantity)
        else:
            self.db.add(
                CartItem(
                    user_id=user.id,
                    customization_id=c.id,
                    quantity=payload.quantity,
                )
            )
        c.status = CustomizationStatus.IN_CART
        self.db.commit()
        return self.get_cart(user)

    def update_cart_item(self, user: User, item_id: UUID, quantity: int) -> CartSummaryResponse:
        item = self.db.get(CartItem, item_id)
        if item is None or item.user_id != user.id:
            raise NotFoundError("Cart item not found.", code="CART_ITEM_NOT_FOUND")
        item.quantity = quantity
        self.db.commit()
        return self.get_cart(user)

    def remove_cart_item(self, user: User, item_id: UUID) -> CartSummaryResponse:
        item = self.db.get(CartItem, item_id)
        if item is None or item.user_id != user.id:
            raise NotFoundError("Cart item not found.", code="CART_ITEM_NOT_FOUND")
        c = self.db.get(TagCustomization, item.customization_id)
        if c and c.status == CustomizationStatus.IN_CART:
            c.status = CustomizationStatus.DRAFT
        self.db.delete(item)
        self.db.commit()
        return self.get_cart(user)

    def create_order_from_cart(self, user: User, payload: CreateOrderRequest) -> Order:
        """Persist immutable order + manufacturing snapshot. Payment gateway remains deferred."""
        cart = self.get_cart(user)
        if not cart.items:
            raise AppException("Your cart is empty.", code="CART_EMPTY", status_code=400)

        order_num = f"PB-{datetime.now(UTC).year}-{uuid4().hex[:6].upper()}"
        order = Order(
            owner_id=user.id,
            order_number=order_num,
            subtotal_paise=cart.subtotal_paise,
            shipping_paise=cart.shipping_paise,
            tax_paise=cart.tax_paise,
            total_paise=cart.total_paise,
            currency="INR",
            status=OrderStatus.CREATED,
            payment_status=PaymentStatus.DEFERRED,
            payment_state=PaymentState.PENDING.value,
            fulfilment_status=FulfilmentStatus.AWAITING_PAYMENT.value,
            shipping_address_snapshot=payload.shipping_address.model_dump(),
            notes=(payload.notes or "").strip() or None,
        )
        self.db.add(order)
        self.db.flush()

        for ci in cart.items:
            c = ci.customization
            snapshot: dict[str, Any] = {
                "product_name": c.product_name,
                "product_material": c.product_material,
                "design_name": c.design_name,
                "setup_mode": c.setup_mode,
                "serial_number": c.qr_serial_number,
                "pet_name_registered": c.pet_name,
                "qr_token_masked": mask_token(c.qr_public_token),
                "qr_public_url": c.qr_public_url,
                "customization": c.customization_data,
                "artwork_url": c.artwork_url,
                "manufacturing_lead_time_text": self.settings.manufacturing_lead_time_text,
            }
            self.db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=c.product_id,
                    design_id=c.design_id,
                    customization_id=c.id,
                    pet_id=c.pet_id,
                    qr_tag_id=c.qr_tag_id,
                    setup_mode=c.setup_mode,
                    quantity=ci.quantity,
                    unit_price_paise=c.unit_price_paise,
                    total_price_paise=ci.line_total_paise,
                    manufacturing_configuration_snapshot=snapshot,
                )
            )
            cust_row = self.db.get(TagCustomization, c.id)
            if cust_row:
                cust_row.status = CustomizationStatus.ORDERED
            cart_row = self.db.get(CartItem, ci.id)
            if cart_row:
                self.db.delete(cart_row)

        self.db.commit()
        return self.get_order(order.id, user)

    def list_orders(self, user: User) -> list[Order]:
        return list(
            self.db.scalars(
                select(Order)
                .where(Order.owner_id == user.id)
                .options(selectinload(Order.items))
                .order_by(Order.created_at.desc())
            ).all()
        )

    def get_order(self, order_id: UUID, actor: User) -> Order:
        order = self.db.scalar(
            select(Order).where(Order.id == order_id).options(selectinload(Order.items))
        )
        if order is None:
            raise NotFoundError("Order not found.", code="ORDER_NOT_FOUND")
        if order.owner_id != actor.id and actor.role not in (UserRole.ADMIN, UserRole.SUPPORT):
            raise ForbiddenError("You do not have permission to view this order.")
        return order

    # --- Admin Tag Design Management ---
    def admin_create_design(
        self, actor: User, payload: TagDesignCreate, ip_address: str | None
    ) -> TagDesignRead:
        product = self.db.get(Product, payload.product_id)
        if product is None:
            raise NotFoundError("Associated product not found.", code="PRODUCT_NOT_FOUND")
        existing = self.db.scalar(select(TagDesign).where(TagDesign.slug == payload.slug))
        if existing is not None:
            raise ConflictError("A design with this slug already exists.", code="SLUG_EXISTS")

        design = TagDesign(
            product_id=payload.product_id,
            slug=payload.slug,
            name=payload.name.strip(),
            description=payload.description.strip(),
            base_shape=payload.base_shape,
            preview_image_url=payload.preview_image_url,
            template_configuration=payload.template_configuration,
            is_active=payload.is_active,
            display_order=payload.display_order,
        )
        self.db.add(design)
        self.db.flush()
        for v in payload.variants:
            self.db.add(TagDesignVariant(design_id=design.id, **v.model_dump()))
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="TAG_DESIGN_CREATED",
                entity_type="tag_design",
                entity_id=str(design.id),
                details={"name": design.name, "slug": design.slug},
                ip_address=ip_address,
            )
        )
        self.db.commit()
        return self.get_design(str(design.id), include_inactive=True)

    def admin_update_design(
        self, actor: User, design_id: UUID, payload: TagDesignUpdate, ip_address: str | None
    ) -> TagDesignRead:
        design = self.db.get(TagDesign, design_id)
        if design is None:
            raise NotFoundError("Tag design not found.", code="DESIGN_NOT_FOUND")
        updates = payload.model_dump(exclude_unset=True)
        for key, value in updates.items():
            setattr(design, key, value)
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="TAG_DESIGN_UPDATED",
                entity_type="tag_design",
                entity_id=str(design.id),
                details={"updated_fields": sorted(updates.keys())},
                ip_address=ip_address,
            )
        )
        self.db.commit()
        return self.get_design(str(design.id), include_inactive=True)

    def admin_add_variant(
        self, actor: User, design_id: UUID, payload: TagDesignVariantCreate, ip_address: str | None
    ) -> TagDesignVariantRead:
        design = self.db.get(TagDesign, design_id)
        if design is None:
            raise NotFoundError("Tag design not found.", code="DESIGN_NOT_FOUND")
        variant = TagDesignVariant(design_id=design.id, **payload.model_dump())
        self.db.add(variant)
        self.db.flush()
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="TAG_VARIANT_ADDED",
                entity_type="tag_design_variant",
                entity_id=str(variant.id),
                details={
                    "design_id": str(design.id),
                    "colour": variant.colour,
                    "finish": variant.finish,
                    "shape": variant.shape.value,
                },
                ip_address=ip_address,
            )
        )
        self.db.commit()
        self.db.refresh(variant)
        return TagDesignVariantRead.model_validate(variant)
