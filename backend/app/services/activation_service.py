import csv
import hashlib
import hmac
import html
import io
import math
import re
import secrets
import zipfile
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import jwt
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.exceptions import AppException, ForbiddenError, NotFoundError
from app.core.security import normalize_phone_e164
from app.models.audit import AdminAuditLog
from app.models.pet import EmergencyContact, Pet, PetStatus
from app.models.pet_identity import PetIdentityEventType
from app.models.product import Product
from app.models.qr import (
    QRInventoryStatus,
    QRSalesChannel,
    QRTag,
    QRTagStatus,
    RetailBatch,
    RetailBatchStatus,
)
from app.models.studio import TagDesign
from app.models.user import User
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
from app.services.pet_identity_service import generate_unique_pet_code, record_identity_event
from app.services.qr_service import build_public_qr_url, generate_qr_svg, mask_token

# Unambiguous alphabet (excludes 0, O, 1, I, L) for printed claim codes and serial numbers.
CLAIM_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
MAX_CLAIM_ATTEMPTS = 5
CLAIM_LOCKOUT_MINUTES = 15
CLAIM_SESSION_TTL_MINUTES = 20
CLAIM_TOKEN_TYPE = "pawback_claim"


def normalize_claim_code(raw: str) -> str:
    """Strip formatting separators and uppercase for consistent hashing."""
    return re.sub(r"[^A-Z0-9]", "", raw.upper())


def format_claim_code(normalized: str) -> str:
    if len(normalized) == 8:
        return f"{normalized[:4]}-{normalized[4:]}"
    return normalized


def generate_claim_code() -> str:
    """Generate a single-use 8-character claim code formatted as XXXX-XXXX."""
    raw = "".join(secrets.choice(CLAIM_ALPHABET) for _ in range(8))
    return f"{raw[:4]}-{raw[4:]}"


def hash_claim_code(public_token: str, raw_claim_code: str) -> str:
    """Keyed HMAC-SHA256 hash bound to public_token; plaintext is never persisted."""
    secret = get_settings().secret_key.encode("utf-8")
    normalized = normalize_claim_code(raw_claim_code)
    message = f"pawback-claim:{public_token}:{normalized}".encode()
    return hmac.new(secret, message, hashlib.sha256).hexdigest()


def verify_claim_code_hash(public_token: str, raw_claim_code: str, expected_hash: str) -> bool:
    candidate = hash_claim_code(public_token, raw_claim_code)
    return hmac.compare_digest(candidate, expected_hash)


def generate_unique_serial_number(db: Session) -> str:
    for _ in range(15):
        body = "".join(secrets.choice(CLAIM_ALPHABET) for _ in range(10))
        serial = f"PB-{body}"
        exists = db.scalar(select(func.count(QRTag.id)).where(QRTag.serial_number == serial))
        if not exists:
            return serial
    raise AppException(
        "Unable to generate a unique tag serial number.",
        code="SERIAL_GEN_FAILED",
        status_code=500,
    )


def generate_unique_public_token(db: Session) -> str:
    for _ in range(15):
        candidate = secrets.token_urlsafe(16)
        exists = db.scalar(select(func.count(QRTag.id)).where(QRTag.public_token == candidate))
        if not exists:
            return candidate
    raise AppException(
        "Unable to generate a unique QR token.",
        code="TOKEN_GEN_FAILED",
        status_code=500,
    )


def mint_unclaimed_tag(
    db: Session,
    *,
    sales_channel: str,
    inventory_status: str,
    owner_user_id: UUID | None = None,
    design_id: UUID | None = None,
    batch_id: UUID | None = None,
    label: str | None = None,
    with_claim_code: bool = True,
) -> tuple[QRTag, str | None]:
    """Create a pre-minted UNCLAIMED tag row (does not commit)."""
    public_token = generate_unique_public_token(db)
    serial_number = generate_unique_serial_number(db)
    plain_code: str | None = None
    code_hash: str | None = None
    if with_claim_code:
        plain_code = generate_claim_code()
        code_hash = hash_claim_code(public_token, plain_code)

    tag = QRTag(
        pet_id=None,
        owner_user_id=owner_user_id,
        design_id=design_id,
        batch_id=batch_id,
        serial_number=serial_number,
        public_token=public_token,
        label=label or "Pawback Tag",
        status=QRTagStatus.UNCLAIMED,
        inventory_status=inventory_status,
        sales_channel=sales_channel,
        claim_code_hash=code_hash,
        failed_claim_attempts=0,
    )
    db.add(tag)
    db.flush()
    return tag, plain_code


def _create_claim_session_token(tag: QRTag) -> tuple[str, int]:
    settings = get_settings()
    ttl = timedelta(minutes=CLAIM_SESSION_TTL_MINUTES)
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": str(tag.id),
        "tok": tag.public_token,
        "typ": CLAIM_TOKEN_TYPE,
        "iat": int(now.timestamp()),
        "exp": int((now + ttl).timestamp()),
        "jti": secrets.token_hex(8),
    }
    token = jwt.encode(payload, settings.secret_key, algorithm=settings.jwt_algorithm)
    return token, int(ttl.total_seconds())


def _decode_claim_session_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "tok", "typ", "exp", "iat"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise AppException(
            "Your activation session has expired. Please re-enter the claim code.",
            code="CLAIM_SESSION_EXPIRED",
            status_code=401,
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise AppException(
            "Invalid activation session.",
            code="CLAIM_SESSION_INVALID",
            status_code=401,
        ) from exc
    if payload.get("typ") != CLAIM_TOKEN_TYPE:
        raise AppException(
            "Invalid activation session type.",
            code="CLAIM_SESSION_INVALID",
            status_code=401,
        )
    return payload


def _generate_batch_code(db: Session) -> str:
    year = datetime.now(UTC).year
    for _ in range(15):
        suffix = "".join(secrets.choice(CLAIM_ALPHABET) for _ in range(6))
        code = f"PB-B{year}-{suffix}"
        exists = db.scalar(select(func.count(RetailBatch.id)).where(RetailBatch.batch_code == code))
        if not exists:
            return code
    raise AppException("Unable to generate batch code.", code="BATCH_CODE_FAILED", status_code=500)


def _render_activation_cards_html(*, batch: RetailBatch, items: list[dict[str, str]]) -> str:
    cards: list[str] = []
    for item in items:
        serial = html.escape(item["serial_number"])
        url = html.escape(item["public_url"])
        code = html.escape(item["claim_code"])
        batch_code = html.escape(batch.batch_code)
        cards.append(
            f"""
            <article class="card">
              <div class="brand">PAWBACK</div>
              <h1>ACTIVATE YOUR TAG</h1>
              <p class="warn">
                Do not buy or use this package if the tamper-evident seal is broken
                or the claim code below was already exposed.
              </p>
              <div class="field">
                <span>Tag Serial</span>
                <strong>{serial}</strong>
              </div>
              <div class="field code-box">
                <span>One-Time Claim Code (Cover With Scratch/Peel Label)</span>
                <strong class="code">{code}</strong>
              </div>
              <p class="steps">
                1. Scan the QR code on your tag.<br/>
                2. Tap <strong>Activate My Tag</strong> and enter the code above.<br/>
                3. Create your pet profile — ready in under a minute.
              </p>
              <div class="meta">Batch {batch_code} &bull; {url}</div>
            </article>
            """
        )
    body = "\n".join(cards)
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Pawback Activation Cards — {html.escape(batch.batch_code)}</title>
  <style>
    body {{ font-family: Arial, sans-serif; background: #f3ebd8; color: #171717; margin: 24px; }}
    .grid {{ display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }}
    .card {{
      background: #fff; border: 2px solid #171717; border-radius: 14px;
      padding: 18px; break-inside: avoid;
    }}
    .brand {{ font-weight: 800; letter-spacing: 0.14em; color: #164e41; font-size: 13px; }}
    h1 {{ font-size: 18px; margin: 6px 0 8px; }}
    .warn {{
      background: #fff2f0; border: 1px solid #c91c18; color: #8c1310;
      padding: 8px 10px; border-radius: 8px; font-size: 11px; margin: 8px 0 12px;
    }}
    .field {{ margin-bottom: 10px; }}
    .field span {{ display: block; font-size: 10px; text-transform: uppercase; color: #555; }}
    .code-box {{
      border: 2px dashed #171717; border-radius: 10px; padding: 10px; background: #ffd000;
    }}
    .code {{ font-family: "Courier New", monospace; font-size: 22px; letter-spacing: 0.12em; }}
    .steps {{ font-size: 11px; line-height: 1.5; margin: 10px 0; }}
    .meta {{ font-size: 9px; color: #666; word-break: break-all; }}
    @media print {{ body {{ background: #fff; margin: 8mm; }} }}
  </style>
</head>
<body>
  <div class="grid">{body}</div>
</body>
</html>
"""


class ActivationService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def verify_claim_credentials(self, payload: ClaimVerifyRequest) -> ClaimVerifyResponse:
        if not payload.public_token and not payload.serial_number:
            raise AppException(
                "Please scan the tag QR code or enter its serial number.",
                code="TAG_IDENTIFIER_REQUIRED",
                status_code=400,
            )

        normalized_code = normalize_claim_code(payload.claim_code)
        if len(normalized_code) < 6 or len(normalized_code) > 12:
            raise AppException(
                "Claim code format is invalid. Check the card inside your package.",
                code="INVALID_CLAIM_CODE_FORMAT",
                status_code=400,
            )

        stmt = select(QRTag).options(selectinload(QRTag.design).selectinload(TagDesign.product))
        if payload.public_token:
            stmt = stmt.where(QRTag.public_token == payload.public_token)
        else:
            stmt = stmt.where(
                func.upper(QRTag.serial_number) == payload.serial_number.upper()  # type: ignore[union-attr]
            )

        tag = self.db.scalar(stmt.with_for_update())
        if tag is None:
            raise AppException(
                "We could not verify this tag and claim code. Please double-check and try again.",
                code="CLAIM_VERIFICATION_FAILED",
                status_code=400,
            )

        now = datetime.now(UTC)
        if tag.claim_locked_until and tag.claim_locked_until > now:
            raise AppException(
                "Too many incorrect attempts. Please wait 15 minutes before trying again.",
                code="CLAIM_LOCKED",
                status_code=429,
            )

        if tag.status == QRTagStatus.ACTIVE or tag.claimed_at is not None:
            raise AppException(
                "This Pawback tag has already been activated.",
                code="TAG_ALREADY_CLAIMED",
                status_code=409,
            )

        if tag.status != QRTagStatus.UNCLAIMED or not tag.claim_code_hash:
            raise AppException(
                "This tag is not eligible for activation. Please contact Pawback support.",
                code="TAG_NOT_ACTIVATABLE",
                status_code=400,
            )

        if tag.inventory_status == QRInventoryStatus.BLOCKED.value:
            raise AppException(
                "This tag has been blocked. Please contact Pawback support.",
                code="TAG_BLOCKED",
                status_code=403,
            )

        if not verify_claim_code_hash(tag.public_token, payload.claim_code, tag.claim_code_hash):
            tag.failed_claim_attempts += 1
            if tag.failed_claim_attempts >= MAX_CLAIM_ATTEMPTS:
                tag.claim_locked_until = now + timedelta(minutes=CLAIM_LOCKOUT_MINUTES)
                self.db.commit()
                raise AppException(
                    "Too many incorrect attempts. Activation is locked for 15 minutes.",
                    code="CLAIM_LOCKED",
                    status_code=429,
                )
            self.db.commit()
            raise AppException(
                "Incorrect claim code. Please check the concealed card inside your package.",
                code="CLAIM_VERIFICATION_FAILED",
                status_code=400,
            )

        # Valid code verified: clear failure counters and issue short-lived claim session JWT.
        tag.failed_claim_attempts = 0
        tag.claim_locked_until = None
        self.db.commit()

        session_token, expires_in = _create_claim_session_token(tag)
        design_name = tag.design.name if tag.design else None
        product_name = tag.design.product.name if tag.design and tag.design.product else None
        return ClaimVerifyResponse(
            claim_session_token=session_token,
            expires_in_seconds=expires_in,
            serial_number=tag.serial_number,
            public_token=tag.public_token,
            masked_token=mask_token(tag.public_token),
            sales_channel=tag.sales_channel,
            design_name=design_name,
            product_name=product_name,
        )

    def activate_tag(self, actor: User, payload: ActivateTagRequest) -> ActivateTagResponse:
        claims = _decode_claim_session_token(payload.claim_session_token)
        tag_id = UUID(str(claims["sub"]))
        expected_token = str(claims["tok"])

        if not payload.existing_pet_id and not payload.new_pet:
            raise AppException(
                "Select an existing pet or create a new pet profile to activate this tag.",
                code="PET_REQUIRED",
                status_code=400,
            )
        if payload.existing_pet_id and payload.new_pet:
            raise AppException(
                "Provide either an existing pet or a new pet profile, not both.",
                code="AMBIGUOUS_PET_SELECTION",
                status_code=400,
            )

        tag = self.db.scalar(select(QRTag).where(QRTag.id == tag_id).with_for_update())
        if tag is None or tag.public_token != expected_token:
            raise NotFoundError("QR tag not found.", code="QR_TAG_NOT_FOUND")

        if tag.status != QRTagStatus.UNCLAIMED or not tag.claim_code_hash:
            raise AppException(
                "This Pawback tag has already been activated or is unavailable.",
                code="TAG_ALREADY_CLAIMED",
                status_code=409,
            )

        if tag.inventory_status == QRInventoryStatus.BLOCKED.value:
            raise AppException(
                "This tag has been blocked. Please contact Pawback support.",
                code="TAG_BLOCKED",
                status_code=403,
            )

        # Online buy-now-set-up-later tags remain reserved for the purchaser's account.
        if (
            tag.sales_channel == QRSalesChannel.ONLINE_LATER.value
            and tag.owner_user_id is not None
            and tag.owner_user_id != actor.id
        ):
            raise ForbiddenError(
                "This tag belongs to another Pawback account.",
                code="TAG_OWNED_BY_OTHER_USER",
            )

        if payload.existing_pet_id:
            pet = self.db.get(Pet, payload.existing_pet_id)
            if pet is None:
                raise NotFoundError("Pet profile not found.", code="PET_NOT_FOUND")
            if pet.owner_id != actor.id:
                raise ForbiddenError("You can only link this tag to your own pet.")
            if pet.status == PetStatus.ARCHIVED:
                raise AppException(
                    "Cannot activate a tag for an archived pet profile.",
                    code="PET_ARCHIVED",
                    status_code=400,
                )
        else:
            p = payload.new_pet
            assert p is not None
            pet = Pet(
                pet_code=generate_unique_pet_code(self.db),
                owner_id=actor.id,
                name=p.name,
                species=p.species,
                breed=p.breed,
                gender=p.gender,
                approximate_age=p.approximate_age,
                colour=p.colour,
                identifying_marks=p.identifying_marks,
                public_medical_notes=p.public_medical_notes,
                public_handling_instructions=p.public_handling_instructions,
                missing_pet_instructions=p.missing_pet_instructions,
                public_show_phone=p.public_show_phone,
                public_show_whatsapp=p.public_show_whatsapp,
                public_show_medical=p.public_show_medical,
                public_show_breed=p.public_show_breed,
                public_show_gender=p.public_show_gender,
                status=PetStatus.ACTIVE,
            )
            self.db.add(pet)
            self.db.flush()
            record_identity_event(
                self.db,
                pet=pet,
                event_type=PetIdentityEventType.PET_CREATED,
                actor_user_id=actor.id,
                details={"source": "tag_activation", "pet_name": pet.name},
            )

            if p.emergency_contact_name and p.emergency_contact_phone:
                try:
                    e164 = normalize_phone_e164(p.emergency_contact_phone)
                except ValueError as exc:
                    raise AppException(str(exc), code="INVALID_PHONE", status_code=400) from exc
                self.db.add(
                    EmergencyContact(
                        pet_id=pet.id,
                        contact_name=p.emergency_contact_name.strip(),
                        phone=e164,
                        priority=1,
                        is_public=True,
                    )
                )

        now = datetime.now(UTC)
        tag.pet_id = pet.id
        tag.owner_user_id = actor.id
        tag.status = QRTagStatus.ACTIVE
        if tag.inventory_status in (
            QRInventoryStatus.AVAILABLE.value,
            QRInventoryStatus.ALLOCATED.value,
        ):
            tag.inventory_status = QRInventoryStatus.SOLD.value
        tag.claimed_at = now
        tag.activated_at = now
        tag.claimed_by_user_id = actor.id
        # Permanently wipe single-use claim code hash on activation.
        tag.claim_code_hash = None
        tag.failed_claim_attempts = 0
        tag.claim_locked_until = None
        if payload.label and payload.label.strip():
            tag.label = payload.label.strip()[:80]

        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.QR_TAG_LINKED,
            actor_user_id=actor.id,
            details={
                "source": "tag_activation",
                "serial_number": tag.serial_number,
                "sales_channel": tag.sales_channel,
            },
        )
        self.db.commit()
        self.db.refresh(tag)
        return ActivateTagResponse(
            tag_id=tag.id,
            serial_number=tag.serial_number,
            public_token=tag.public_token,
            public_url=build_public_qr_url(tag.public_token),
            pet_id=pet.id,
            pet_name=pet.name,
            status=tag.status,
            claimed_at=now,
        )

    def list_owner_tags(self, actor: User) -> list[OwnerTagSummary]:
        owned_pet_ids = select(Pet.id).where(Pet.owner_id == actor.id)
        stmt = (
            select(QRTag)
            .where(or_(QRTag.owner_user_id == actor.id, QRTag.pet_id.in_(owned_pet_ids)))
            .options(
                selectinload(QRTag.pet),
                selectinload(QRTag.batch),
                selectinload(QRTag.design).selectinload(TagDesign.product),
            )
            .order_by(QRTag.created_at.desc())
        )
        rows = list(self.db.scalars(stmt).all())
        items: list[OwnerTagSummary] = []
        for tag in rows:
            product_name = tag.design.product.name if tag.design and tag.design.product else None
            items.append(
                OwnerTagSummary(
                    id=tag.id,
                    serial_number=tag.serial_number,
                    public_token=tag.public_token,
                    masked_token=mask_token(tag.public_token),
                    public_url=build_public_qr_url(tag.public_token),
                    label=tag.label,
                    status=tag.status,
                    inventory_status=tag.inventory_status,
                    sales_channel=tag.sales_channel,
                    pet_id=tag.pet_id,
                    pet_name=tag.pet.name if tag.pet else None,
                    batch_code=tag.batch.batch_code if tag.batch else None,
                    design_name=tag.design.name if tag.design else None,
                    product_name=product_name,
                    claimed_at=tag.claimed_at,
                    activated_at=tag.activated_at,
                    created_at=tag.created_at,
                    needs_activation=(tag.status == QRTagStatus.UNCLAIMED),
                )
            )
        return items

    def list_inventory(
        self,
        *,
        search: str | None = None,
        status: QRTagStatus | None = None,
        inventory_status: str | None = None,
        sales_channel: str | None = None,
        batch_id: UUID | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> tuple[list[AdminQRInventoryItem], int]:
        stmt = (
            select(QRTag)
            .outerjoin(Pet, QRTag.pet_id == Pet.id)
            .outerjoin(User, QRTag.owner_user_id == User.id)
            .outerjoin(RetailBatch, QRTag.batch_id == RetailBatch.id)
            .options(
                selectinload(QRTag.pet),
                selectinload(QRTag.design),
                selectinload(QRTag.batch),
            )
        )
        if status:
            stmt = stmt.where(QRTag.status == status)
        if inventory_status:
            stmt = stmt.where(QRTag.inventory_status == inventory_status)
        if sales_channel:
            stmt = stmt.where(QRTag.sales_channel == sales_channel)
        if batch_id:
            stmt = stmt.where(QRTag.batch_id == batch_id)
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    QRTag.serial_number.ilike(term),
                    QRTag.public_token.ilike(term),
                    Pet.name.ilike(term),
                    User.email.ilike(term),
                    RetailBatch.batch_code.ilike(term),
                    RetailBatch.allocated_partner.ilike(term),
                )
            )

        total = int(self.db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
        offset = (page - 1) * page_size
        tags = list(
            self.db.scalars(
                stmt.order_by(QRTag.created_at.desc()).offset(offset).limit(page_size)
            ).all()
        )
        owner_ids = {t.owner_user_id for t in tags if t.owner_user_id}
        owner_emails: dict[UUID, str] = {}
        if owner_ids:
            rows = self.db.execute(select(User.id, User.email).where(User.id.in_(owner_ids))).all()
            owner_emails = {r[0]: r[1] for r in rows}

        now = datetime.now(UTC)
        items = [
            AdminQRInventoryItem(
                id=t.id,
                serial_number=t.serial_number,
                public_token_masked=mask_token(t.public_token),
                public_url=build_public_qr_url(t.public_token),
                status=t.status,
                inventory_status=t.inventory_status,
                sales_channel=t.sales_channel,
                pet_id=t.pet_id,
                pet_name=t.pet.name if t.pet else None,
                owner_email=owner_emails.get(t.owner_user_id) if t.owner_user_id else None,
                design_name=t.design.name if t.design else None,
                batch_code=t.batch.batch_code if t.batch else None,
                allocated_partner=t.batch.allocated_partner if t.batch else None,
                claimed_at=t.claimed_at,
                failed_claim_attempts=t.failed_claim_attempts,
                is_locked=bool(t.claim_locked_until and t.claim_locked_until > now),
                created_at=t.created_at,
            )
            for t in tags
        ]
        return items, total

    def update_tag_state(
        self,
        actor: User,
        tag_id: UUID,
        payload: AdminQRTagStateUpdateRequest,
        ip_address: str | None,
    ) -> AdminQRInventoryItem:
        tag = self.db.scalar(
            select(QRTag)
            .where(QRTag.id == tag_id)
            .options(
                selectinload(QRTag.pet),
                selectinload(QRTag.design),
                selectinload(QRTag.batch),
            )
        )
        if tag is None:
            raise NotFoundError("QR tag not found.", code="QR_TAG_NOT_FOUND")

        changes: dict[str, str] = {}
        if payload.status is not None:
            tag.status = payload.status
            if payload.status in (QRTagStatus.REVOKED, QRTagStatus.RETIRED):
                tag.revoked_at = datetime.now(UTC)
            changes["status"] = payload.status.value
        if payload.inventory_status is not None:
            tag.inventory_status = payload.inventory_status.value
            changes["inventory_status"] = payload.inventory_status.value

        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="QR_TAG_STATE_UPDATED",
                entity_type="qr_tag",
                entity_id=str(tag.id),
                details={
                    "serial_number": tag.serial_number,
                    "changes": changes,
                    "reason": payload.reason,
                },
                ip_address=ip_address,
            )
        )
        self.db.commit()
        self.db.refresh(tag)

        owner_email: str | None = None
        if tag.owner_user_id:
            owner_email = self.db.scalar(select(User.email).where(User.id == tag.owner_user_id))
        now = datetime.now(UTC)
        return AdminQRInventoryItem(
            id=tag.id,
            serial_number=tag.serial_number,
            public_token_masked=mask_token(tag.public_token),
            public_url=build_public_qr_url(tag.public_token),
            status=tag.status,
            inventory_status=tag.inventory_status,
            sales_channel=tag.sales_channel,
            pet_id=tag.pet_id,
            pet_name=tag.pet.name if tag.pet else None,
            owner_email=owner_email,
            design_name=tag.design.name if tag.design else None,
            batch_code=tag.batch.batch_code if tag.batch else None,
            allocated_partner=tag.batch.allocated_partner if tag.batch else None,
            claimed_at=tag.claimed_at,
            failed_claim_attempts=tag.failed_claim_attempts,
            is_locked=bool(tag.claim_locked_until and tag.claim_locked_until > now),
            created_at=tag.created_at,
        )

    def list_batches(self) -> list[RetailBatchRead]:
        batches = list(
            self.db.scalars(
                select(RetailBatch)
                .options(selectinload(RetailBatch.product), selectinload(RetailBatch.design))
                .order_by(RetailBatch.created_at.desc())
            ).all()
        )
        if not batches:
            return []

        batch_ids = [b.id for b in batches]
        counts_rows = self.db.execute(
            select(
                QRTag.batch_id,
                func.sum(case((QRTag.status == QRTagStatus.UNCLAIMED, 1), else_=0)),
                func.sum(case((QRTag.status == QRTagStatus.ACTIVE, 1), else_=0)),
                func.sum(
                    case((QRTag.inventory_status == QRInventoryStatus.ALLOCATED.value, 1), else_=0)
                ),
                func.sum(
                    case((QRTag.inventory_status == QRInventoryStatus.SOLD.value, 1), else_=0)
                ),
                func.sum(
                    case((QRTag.inventory_status == QRInventoryStatus.BLOCKED.value, 1), else_=0)
                ),
            )
            .where(QRTag.batch_id.in_(batch_ids))
            .group_by(QRTag.batch_id)
        ).all()
        stats = {r[0]: tuple(int(x or 0) for x in r[1:]) for r in counts_rows}

        result: list[RetailBatchRead] = []
        for b in batches:
            unclaimed, active, allocated, sold, blocked = stats.get(b.id, (0, 0, 0, 0, 0))
            result.append(
                RetailBatchRead(
                    id=b.id,
                    batch_code=b.batch_code,
                    batch_name=b.batch_name,
                    product_id=b.product_id,
                    product_name=b.product.name if b.product else "Unknown",
                    design_id=b.design_id,
                    design_name=b.design.name if b.design else None,
                    quantity=b.quantity,
                    allocated_partner=b.allocated_partner,
                    allocation_date=b.allocation_date,
                    batch_status=b.batch_status,
                    internal_notes=b.internal_notes,
                    exported_at=b.exported_at,
                    created_at=b.created_at,
                    unclaimed_count=unclaimed,
                    active_count=active,
                    allocated_count=allocated,
                    sold_count=sold,
                    blocked_count=blocked,
                )
            )
        return result

    def generate_retail_batch_zip(
        self,
        actor: User,
        payload: RetailBatchCreateRequest,
        ip_address: str | None,
    ) -> tuple[bytes, str]:
        product = self.db.get(Product, payload.product_id)
        if product is None:
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        design: TagDesign | None = None
        if payload.design_id:
            design = self.db.get(TagDesign, payload.design_id)
            if design is None:
                raise NotFoundError("Tag design not found.", code="DESIGN_NOT_FOUND")

        now = datetime.now(UTC)
        partner = payload.allocated_partner.strip() if payload.allocated_partner else None
        inv_status = (
            QRInventoryStatus.ALLOCATED.value if partner else QRInventoryStatus.AVAILABLE.value
        )
        batch_status = (
            RetailBatchStatus.ALLOCATED.value if partner else RetailBatchStatus.GENERATED.value
        )

        batch = RetailBatch(
            batch_code=_generate_batch_code(self.db),
            batch_name=payload.batch_name,
            product_id=product.id,
            design_id=design.id if design else None,
            quantity=payload.quantity,
            allocated_partner=partner,
            allocation_date=now if partner else None,
            batch_status=batch_status,
            internal_notes=payload.internal_notes,
            created_by_user_id=actor.id,
            exported_at=now,
        )
        self.db.add(batch)
        self.db.flush()

        manifest_items: list[dict[str, str]] = []
        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for _ in range(payload.quantity):
                tag, plain_code = mint_unclaimed_tag(
                    self.db,
                    sales_channel=payload.sales_channel,
                    inventory_status=inv_status,
                    design_id=design.id if design else None,
                    batch_id=batch.id,
                    label=f"{batch.batch_code} Tag",
                    with_claim_code=True,
                )
                assert plain_code is not None
                public_url = build_public_qr_url(tag.public_token)
                manifest_items.append(
                    {
                        "serial_number": tag.serial_number,
                        "public_token": tag.public_token,
                        "public_url": public_url,
                        "claim_code": plain_code,
                        "batch_code": batch.batch_code,
                        "sales_channel": payload.sales_channel,
                        "allocated_partner": partner or "",
                    }
                )
                # QR SVG contains public URL ONLY — NEVER the claim code.
                svg_bytes = generate_qr_svg(public_url)
                zf.writestr(f"qr_svgs/{tag.serial_number}.svg", svg_bytes)

            csv_buf = io.StringIO()
            writer = csv.DictWriter(
                csv_buf,
                fieldnames=[
                    "serial_number",
                    "public_token",
                    "public_url",
                    "claim_code",
                    "batch_code",
                    "sales_channel",
                    "allocated_partner",
                ],
            )
            writer.writeheader()
            writer.writerows(manifest_items)
            zf.writestr("manifest.csv", csv_buf.getvalue().encode("utf-8"))
            zf.writestr(
                "activation_cards.html",
                _render_activation_cards_html(batch=batch, items=manifest_items).encode("utf-8"),
            )

        # Audit log intentionally omits claim codes and raw tokens.
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="RETAIL_BATCH_GENERATED",
                entity_type="retail_batch",
                entity_id=str(batch.id),
                details={
                    "batch_code": batch.batch_code,
                    "quantity": payload.quantity,
                    "sales_channel": payload.sales_channel,
                    "allocated_partner": partner,
                },
                ip_address=ip_address,
            )
        )
        self.db.commit()
        return zip_buf.getvalue(), f"{batch.batch_code}-print-pack.zip"

    def allocate_batch(
        self,
        actor: User,
        batch_id: UUID,
        payload: RetailBatchAllocateRequest,
        ip_address: str | None,
    ) -> RetailBatchRead:
        batch = self.db.scalar(
            select(RetailBatch)
            .where(RetailBatch.id == batch_id)
            .options(selectinload(RetailBatch.product), selectinload(RetailBatch.design))
        )
        if batch is None:
            raise NotFoundError("Retail batch not found.", code="BATCH_NOT_FOUND")

        now = datetime.now(UTC)
        partner = payload.allocated_partner.strip()
        batch.allocated_partner = partner
        batch.allocation_date = now
        batch.batch_status = RetailBatchStatus.ALLOCATED.value
        if payload.internal_notes is not None:
            batch.internal_notes = payload.internal_notes

        # Move AVAILABLE unclaimed tags to ALLOCATED — never mark as SOLD until activated/bought.
        tags = list(
            self.db.scalars(
                select(QRTag).where(
                    QRTag.batch_id == batch.id,
                    QRTag.status == QRTagStatus.UNCLAIMED,
                    QRTag.inventory_status == QRInventoryStatus.AVAILABLE.value,
                )
            ).all()
        )
        for t in tags:
            t.inventory_status = QRInventoryStatus.ALLOCATED.value

        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="RETAIL_BATCH_ALLOCATED",
                entity_type="retail_batch",
                entity_id=str(batch.id),
                details={
                    "batch_code": batch.batch_code,
                    "allocated_partner": partner,
                    "tags_allocated": len(tags),
                },
                ip_address=ip_address,
            )
        )
        self.db.commit()
        return next(b for b in self.list_batches() if b.id == batch.id)


def calc_total_pages(total: int, page_size: int) -> int:
    return max(1, math.ceil(total / page_size)) if total > 0 else 1
