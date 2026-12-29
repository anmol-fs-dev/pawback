import io
import secrets
from datetime import UTC, datetime
from urllib.parse import quote
from uuid import UUID

import qrcode
from PIL import Image, ImageDraw, ImageFont
from qrcode.constants import ERROR_CORRECT_H
from qrcode.image.svg import SvgPathImage
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppException, ForbiddenError, NotFoundError
from app.models.pet import Pet, PetStatus
from app.models.pet_identity import PetIdentityEventType
from app.models.qr import QRInventoryStatus, QRSalesChannel, QRTag, QRTagStatus
from app.models.user import User, UserRole
from app.repositories.pet_repo import PetRepository
from app.repositories.qr_repo import QRTagRepository
from app.repositories.user_repo import UserRepository
from app.schemas.qr import (
    PublicEmergencyContact,
    PublicLookupState,
    PublicPetLookupResponse,
    PublicPetProfile,
    QRTagCreate,
    QRTagDesignSummary,
    QRTagRead,
    QRTagReplaceRequest,
)
from app.services.pet_identity_service import record_identity_event


def mask_token(token: str) -> str:
    if len(token) <= 6:
        return "••••"
    return f"••••{token[-4:]}"


def build_public_qr_url(token: str) -> str:
    base = get_settings().frontend_url.rstrip("/")
    return f"{base}/p/{token}"


def generate_qr_png(url: str, *, box_size: int = 12, border: int = 4) -> bytes:
    """Generate high-contrast black-on-white PNG QR code with Level-H error correction."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_H,
        box_size=box_size,
        border=border,
    )
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#000000", back_color="#FFFFFF").convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def generate_qr_svg(url: str, *, border: int = 4) -> bytes:
    """Generate scalable single-path SVG QR code suitable for metal/acrylic laser engraving."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_H,
        box_size=10,
        border=border,
    )
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(image_factory=SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue()


def _load_font(size: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for name in ("DejaVuSans-Bold.ttf", "arialbd.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def generate_printable_artwork_png(*, pet_name: str, token: str, url: str) -> bytes:
    """Render a print-ready branded collar-tag artwork preserving the full QR quiet zone."""
    width, height = 720, 960
    canvas = Image.new("RGB", (width, height), "#FFFFFF")
    draw = ImageDraw.Draw(canvas)

    # Outer forest-green border frame
    draw.rounded_rectangle(
        [(24, 24), (width - 24, height - 24)], radius=40, outline="#174C3C", width=10
    )
    # Top brand band
    draw.rounded_rectangle([(44, 44), (width - 44, 170)], radius=28, fill="#174C3C")

    font_brand = _load_font(44)
    font_name = _load_font(54)
    font_cta = _load_font(30)
    font_sub = _load_font(22)

    brand_text = "PAWBACK"
    bbox = draw.textbbox((0, 0), brand_text, font=font_brand)
    draw.text(((width - (bbox[2] - bbox[0])) // 2, 82), brand_text, fill="#FFFFFF", font=font_brand)

    display_name = (pet_name or "PET").strip()[:18].upper()
    nb = draw.textbbox((0, 0), display_name, font=font_name)
    draw.text(((width - (nb[2] - nb[0])) // 2, 200), display_name, fill="#202A25", font=font_name)

    # Crisp black-on-white QR code preserving full 4-module white quiet zone
    qr_bytes = generate_qr_png(url, box_size=14, border=4)
    with Image.open(io.BytesIO(qr_bytes)) as qr_img:
        qr_size = 520
        qr_resized = qr_img.resize((qr_size, qr_size), Image.Resampling.NEAREST)
        qr_x = (width - qr_size) // 2
        qr_y = 285
        canvas.paste(qr_resized, (qr_x, qr_y))

    cta = "SCAN TO HELP ME HOME"
    cb = draw.textbbox((0, 0), cta, font=font_cta)
    draw.text(((width - (cb[2] - cb[0])) // 2, 835), cta, fill="#174C3C", font=font_cta)

    sub = f"No app needed  •  ID {mask_token(token)}"
    sb = draw.textbbox((0, 0), sub, font=font_sub)
    draw.text(((width - (sb[2] - sb[0])) // 2, 886), sub, fill="#6B756F", font=font_sub)

    buf = io.BytesIO()
    canvas.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def to_qr_read(tag: QRTag, *, latest_design: QRTagDesignSummary | None = None) -> QRTagRead:
    return QRTagRead(
        id=tag.id,
        pet_id=tag.pet_id,
        serial_number=tag.serial_number,
        public_token=tag.public_token,
        masked_token=mask_token(tag.public_token),
        public_url=build_public_qr_url(tag.public_token),
        label=tag.label,
        status=tag.status,
        inventory_status=tag.inventory_status,
        sales_channel=tag.sales_channel,
        claimed_at=tag.claimed_at,
        created_at=tag.created_at,
        updated_at=tag.updated_at,
        activated_at=tag.activated_at,
        revoked_at=tag.revoked_at,
        replaced_by_id=tag.replaced_by_id,
        latest_design=latest_design,
    )


def load_latest_design_summaries(
    db: Session, tag_ids: list[UUID]
) -> dict[UUID, QRTagDesignSummary]:
    """Attach the newest saved physical TagCustomization summary for each QR tag ID."""
    if not tag_ids:
        return {}
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload

    from app.models.studio import TagCustomization, TagDesign

    rows = db.scalars(
        select(TagCustomization)
        .where(TagCustomization.qr_tag_id.in_(tag_ids))
        .options(selectinload(TagCustomization.design).selectinload(TagDesign.product))
        .order_by(TagCustomization.updated_at.desc(), TagCustomization.created_at.desc())
    ).all()

    result: dict[UUID, QRTagDesignSummary] = {}
    for c in rows:
        if c.qr_tag_id in result:
            continue
        data = c.customization_data or {}
        design = c.design
        product = design.product
        result[c.qr_tag_id] = QRTagDesignSummary(
            customization_id=c.id,
            design_id=design.id,
            design_name=design.name,
            product_name=product.name,
            product_material=product.material,
            shape=str(data.get("shape", design.base_shape.value)),
            colour=str(data.get("colour", "Forest Green")),
            colour_hex=str(data.get("colour_hex", "#174C3C")),
            finish=str(data.get("finish", "Matte")),
            pet_name_display=str(data.get("pet_name_display", "")),
            font=str(data.get("font", "Manrope")),
            decoration=str(data.get("decoration", "none")),
            qr_placement=str(data.get("qr_placement", "center")),
            unit_price_paise=c.unit_price_paise,
            artwork_url=f"/api/v1/customizations/{c.id}/artwork",
            updated_at=c.updated_at,
        )
    return result


class QRService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.tags = QRTagRepository(db)
        self.pets = PetRepository(db)
        self.users = UserRepository(db)

    def _generate_unique_token(self) -> str:
        for _ in range(10):
            candidate = secrets.token_urlsafe(16)
            if not self.tags.token_exists(candidate):
                return candidate
        raise AppException(
            "Unable to generate a unique QR token.", code="TOKEN_GEN_FAILED", status_code=500
        )

    def _get_authorized_pet(
        self, pet_id: UUID, actor: User, *, allow_support_read: bool = False
    ) -> Pet:
        pet = self.pets.get_by_id(pet_id, include_contacts=False)
        if pet is None:
            raise NotFoundError("Pet profile not found.", code="PET_NOT_FOUND")
        if pet.owner_id == actor.id or actor.role == UserRole.ADMIN:
            return pet
        if allow_support_read and actor.role == UserRole.SUPPORT:
            return pet
        raise ForbiddenError("You do not have permission to access this pet's QR tags.")

    def _generate_serial_number(self) -> str:
        alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
        from sqlalchemy import func, select

        for _ in range(15):
            candidate = "PB-" + "".join(secrets.choice(alphabet) for _ in range(10))
            exists = self.db.scalar(
                select(func.count(QRTag.id)).where(QRTag.serial_number == candidate)
            )
            if not exists:
                return candidate
        raise AppException(
            "Unable to generate a unique serial number.",
            code="SERIAL_GEN_FAILED",
            status_code=500,
        )

    def _get_authorized_tag(
        self, tag_id: UUID, actor: User, *, allow_support_read: bool = False
    ) -> tuple[QRTag, Pet]:
        tag = self.tags.get_by_id(tag_id)
        if tag is None:
            raise NotFoundError("QR tag not found.", code="QR_TAG_NOT_FOUND")
        if tag.pet_id is None:
            raise AppException(
                "This QR tag has not been activated for a pet yet.",
                code="TAG_UNCLAIMED",
                status_code=400,
            )
        pet = self._get_authorized_pet(tag.pet_id, actor, allow_support_read=allow_support_read)
        return tag, pet

    def create_tag(self, pet_id: UUID, actor: User, payload: QRTagCreate) -> QRTag:
        pet = self._get_authorized_pet(pet_id, actor)
        if pet.status == PetStatus.ARCHIVED:
            raise AppException(
                "Cannot generate a QR tag for an archived pet profile.",
                code="PET_ARCHIVED",
                status_code=400,
            )

        now = datetime.now(UTC)
        tag = QRTag(
            pet_id=pet.id,
            owner_user_id=actor.id,
            serial_number=self._generate_serial_number(),
            public_token=self._generate_unique_token(),
            label=payload.label or "Collar QR Tag",
            status=QRTagStatus.ACTIVE,
            inventory_status=QRInventoryStatus.SOLD.value,
            sales_channel=QRSalesChannel.ONLINE.value,
            activated_at=now,
            claimed_at=now,
            claimed_by_user_id=actor.id,
        )
        self.tags.create(tag)
        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.QR_TAG_LINKED,
            actor_user_id=actor.id,
            details={
                "serial_number": tag.serial_number,
                "masked_token": mask_token(tag.public_token),
            },
        )
        self.db.commit()
        self.db.refresh(tag)
        return tag

    def list_tags_for_pet(self, pet_id: UUID, actor: User) -> list[QRTag]:
        self._get_authorized_pet(pet_id, actor, allow_support_read=True)
        return self.tags.list_for_pet(pet_id)

    def get_tag(self, tag_id: UUID, actor: User) -> QRTag:
        tag, _ = self._get_authorized_tag(tag_id, actor, allow_support_read=True)
        return tag

    def download_tag_image(
        self, tag_id: UUID, actor: User, *, fmt: str = "png"
    ) -> tuple[bytes, str, str]:
        tag, pet = self._get_authorized_tag(tag_id, actor)
        url = build_public_qr_url(tag.public_token)
        safe_pet = "".join(ch for ch in pet.name.lower() if ch.isalnum()) or "pet"
        fmt_lower = fmt.lower()
        if fmt_lower == "svg":
            return (
                generate_qr_svg(url),
                "image/svg+xml",
                f"pawback-{safe_pet}-{tag.public_token[-6:]}.svg",
            )
        if fmt_lower == "png":
            return (
                generate_qr_png(url),
                "image/png",
                f"pawback-{safe_pet}-{tag.public_token[-6:]}.png",
            )
        raise AppException("Format must be 'png' or 'svg'.", code="INVALID_FORMAT", status_code=400)

    def download_tag_artwork(self, tag_id: UUID, actor: User) -> tuple[bytes, str, str]:
        tag, pet = self._get_authorized_tag(tag_id, actor)
        url = build_public_qr_url(tag.public_token)
        safe_pet = "".join(ch for ch in pet.name.lower() if ch.isalnum()) or "pet"
        artwork = generate_printable_artwork_png(pet_name=pet.name, token=tag.public_token, url=url)
        return artwork, "image/png", f"pawback-tag-artwork-{safe_pet}-{tag.public_token[-6:]}.png"

    def deactivate_tag(self, tag_id: UUID, actor: User) -> QRTag:
        tag, _ = self._get_authorized_tag(tag_id, actor)
        if tag.status in (QRTagStatus.REVOKED, QRTagStatus.REPLACED):
            return tag
        tag.status = QRTagStatus.REVOKED
        tag.revoked_at = datetime.now(UTC)
        self.db.commit()
        self.db.refresh(tag)
        return tag

    def replace_tag(self, tag_id: UUID, actor: User, payload: QRTagReplaceRequest) -> QRTag:
        """Transaction-safe tag replacement (PRD §7.10)."""
        old_tag, pet = self._get_authorized_tag(tag_id, actor)
        if pet.status == PetStatus.ARCHIVED:
            raise AppException(
                "Cannot replace a QR tag for an archived pet.",
                code="PET_ARCHIVED",
                status_code=400,
            )

        now = datetime.now(UTC)
        new_tag = QRTag(
            pet_id=pet.id,
            owner_user_id=pet.owner_id,
            serial_number=self._generate_serial_number(),
            public_token=self._generate_unique_token(),
            label=payload.label or old_tag.label or "Replacement QR Tag",
            status=QRTagStatus.ACTIVE if payload.activate_immediately else QRTagStatus.INACTIVE,
            inventory_status=QRInventoryStatus.SOLD.value,
            sales_channel=QRSalesChannel.ONLINE.value,
            activated_at=now if payload.activate_immediately else None,
            claimed_at=now if payload.activate_immediately else None,
            claimed_by_user_id=actor.id if payload.activate_immediately else None,
        )
        try:
            self.tags.create(new_tag)
            if payload.activate_immediately and old_tag.status != QRTagStatus.REPLACED:
                old_tag.status = QRTagStatus.REPLACED
                old_tag.revoked_at = now
                old_tag.replaced_by_id = new_tag.id
            record_identity_event(
                self.db,
                pet=pet,
                event_type=PetIdentityEventType.QR_TAG_REPLACED,
                actor_user_id=actor.id,
                details={
                    "old_serial": old_tag.serial_number,
                    "new_serial": new_tag.serial_number,
                },
            )
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise
        self.db.refresh(new_tag)
        return new_tag

    def resolve_public_token(self, token: str) -> PublicPetLookupResponse:
        """Resolve public QR URL safely without leaking internal IDs or private owner info."""
        cleaned = token.strip()
        if not cleaned or len(cleaned) > 64:
            return PublicPetLookupResponse(
                state=PublicLookupState.NOT_FOUND,
                message="This QR identification tag is not recognized.",
            )

        tag = self.tags.get_by_token(cleaned, with_pet=True)
        if tag is None:
            return PublicPetLookupResponse(
                state=PublicLookupState.NOT_FOUND,
                message="This QR identification tag is not recognized.",
            )

        if tag.status == QRTagStatus.UNCLAIMED:
            if tag.inventory_status == QRInventoryStatus.BLOCKED.value:
                return PublicPetLookupResponse(
                    state=PublicLookupState.INACTIVE_TAG,
                    message=(
                        "This QR tag is inactive or has been revoked. "
                        "Please contact Pawback support if you need help."
                    ),
                )
            return PublicPetLookupResponse(
                state=PublicLookupState.UNCLAIMED_TAG,
                serial_number=tag.serial_number,
                message="Your Pawback tag is ready to activate.",
            )

        if tag.status != QRTagStatus.ACTIVE:
            return PublicPetLookupResponse(
                state=PublicLookupState.INACTIVE_TAG,
                message=(
                    "This QR tag is inactive or has been revoked. "
                    "Please contact Pawback support if you need help."
                ),
            )

        pet: Pet | None = tag.pet
        if pet is None or pet.status == PetStatus.ARCHIVED:
            return PublicPetLookupResponse(
                state=PublicLookupState.ARCHIVED_PET,
                message="This pet identification profile is currently unavailable.",
            )

        owner = self.users.get_by_id(pet.owner_id)
        owner_phone = (
            owner.phone if owner and owner.is_active and owner.deleted_at is None else None
        )

        show_call = bool(pet.public_show_phone and owner_phone)
        show_wa = bool(pet.public_show_whatsapp and owner_phone)
        wa_url: str | None = None
        if show_wa and owner_phone:
            digits = "".join(ch for ch in owner_phone if ch.isdigit())
            msg = quote(
                f"Hello, I found your pet {pet.name}. I scanned the QR tag attached to its "
                "collar and would like to help reunite you."
            )
            wa_url = f"https://wa.me/{digits}?text={msg}"

        public_contacts = [
            PublicEmergencyContact(
                contact_name=c.contact_name,
                phone=c.phone,
                priority=c.priority,
            )
            for c in sorted(pet.emergency_contacts, key=lambda x: (x.priority, x.created_at))
            if c.is_public
        ]

        return PublicPetLookupResponse(
            state=PublicLookupState.OK,
            message="Pet identification profile loaded.",
            pet=PublicPetProfile(
                name=pet.name,
                species=pet.species,
                breed=pet.breed if pet.public_show_breed else None,
                gender=pet.gender if pet.public_show_gender else None,
                approximate_age=pet.approximate_age,
                colour=pet.colour,
                identifying_marks=pet.identifying_marks,
                photo_url=pet.photo_url,
                public_medical_notes=pet.public_medical_notes if pet.public_show_medical else None,
                public_handling_instructions=pet.public_handling_instructions,
                missing_pet_instructions=pet.missing_pet_instructions,
                status=pet.status,
                show_call_button=show_call,
                show_whatsapp_button=show_wa,
                owner_phone=owner_phone if show_call else None,
                whatsapp_url=wa_url,
                public_contacts=public_contacts,
            ),
        )
