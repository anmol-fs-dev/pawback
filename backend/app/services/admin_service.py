import math
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, NotFoundError
from app.models.audit import AdminAuditLog
from app.models.pet import Pet, PetStatus
from app.models.product import Product
from app.models.qr import QRTag, QRTagStatus
from app.models.recovery import FoundReport, FoundReportStatus, ScanEvent, ScanEventType
from app.models.user import User
from app.schemas.admin import (
    AdminAnalyticsResponse,
    AdminAuditLogRead,
    AdminDashboardResponse,
    AdminFoundReportItem,
    AdminPetItem,
    AdminQRTagItem,
    DailyMetricPoint,
    ProductCreate,
    ProductUpdate,
)
from app.services.qr_service import mask_token


class ProductService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_products(self, *, include_inactive: bool = False) -> list[Product]:
        stmt = select(Product)
        if not include_inactive:
            stmt = stmt.where(Product.is_active.is_(True))
        stmt = stmt.order_by(Product.display_order.asc(), Product.created_at.asc())
        return list(self.db.scalars(stmt).all())

    def get_product(self, product_id: UUID, *, allow_inactive: bool = False) -> Product:
        product = self.db.get(Product, product_id)
        if product is None or (not allow_inactive and not product.is_active):
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        return product

    def create_product(
        self, actor: User, payload: ProductCreate, ip_address: str | None
    ) -> Product:
        existing = self.db.scalar(select(Product).where(Product.slug == payload.slug))
        if existing is not None:
            raise ConflictError("A product with this slug already exists.", code="SLUG_EXISTS")
        product = Product(**payload.model_dump())
        self.db.add(product)
        self.db.flush()
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="PRODUCT_CREATED",
                entity_type="product",
                entity_id=str(product.id),
                details={"name": product.name, "price_paise": product.price_paise},
                ip_address=ip_address,
            )
        )
        self.db.commit()
        self.db.refresh(product)
        return product

    def update_product(
        self, actor: User, product_id: UUID, payload: ProductUpdate, ip_address: str | None
    ) -> Product:
        product = self.get_product(product_id, allow_inactive=True)
        updates = payload.model_dump(exclude_unset=True)
        for key, value in updates.items():
            setattr(product, key, value)
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="PRODUCT_UPDATED",
                entity_type="product",
                entity_id=str(product.id),
                details={"updated_fields": sorted(updates.keys())},
                ip_address=ip_address,
            )
        )
        self.db.commit()
        self.db.refresh(product)
        return product

    def deactivate_product(self, actor: User, product_id: UUID, ip_address: str | None) -> Product:
        product = self.get_product(product_id, allow_inactive=True)
        product.is_active = False
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action="PRODUCT_DEACTIVATED",
                entity_type="product",
                entity_id=str(product.id),
                details={"name": product.name},
                ip_address=ip_address,
            )
        )
        self.db.commit()
        self.db.refresh(product)
        return product


class AdminService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _audit(
        self,
        actor: User,
        action: str,
        entity_type: str,
        entity_id: str,
        details: dict[str, Any],
        ip_address: str | None,
    ) -> None:
        self.db.add(
            AdminAuditLog(
                actor_user_id=actor.id,
                action=action,
                entity_type=entity_type,
                entity_id=entity_id,
                details=details,
                ip_address=ip_address,
            )
        )

    def get_dashboard(self) -> AdminDashboardResponse:
        total_users = int(
            self.db.scalar(select(func.count(User.id)).where(User.deleted_at.is_(None))) or 0
        )
        active_users = int(
            self.db.scalar(
                select(func.count(User.id)).where(
                    User.deleted_at.is_(None), User.is_active.is_(True)
                )
            )
            or 0
        )
        pet_counts = dict(
            self.db.execute(select(Pet.status, func.count(Pet.id)).group_by(Pet.status)).all()
        )
        qr_counts = dict(
            self.db.execute(select(QRTag.status, func.count(QRTag.id)).group_by(QRTag.status)).all()
        )
        total_scans = int(
            self.db.scalar(
                select(func.count(ScanEvent.id)).where(ScanEvent.event_type == ScanEventType.SCAN)
            )
            or 0
        )
        total_clicks = int(
            self.db.scalar(
                select(func.count(ScanEvent.id)).where(
                    ScanEvent.event_type.in_(
                        [ScanEventType.CALL_CLICK, ScanEventType.WHATSAPP_CLICK]
                    )
                )
            )
            or 0
        )
        total_reports = int(self.db.scalar(select(func.count(FoundReport.id))) or 0)
        open_reports = int(
            self.db.scalar(
                select(func.count(FoundReport.id)).where(
                    FoundReport.status.in_([FoundReportStatus.NEW, FoundReportStatus.CONTACTED])
                )
            )
            or 0
        )
        active_products = int(
            self.db.scalar(select(func.count(Product.id)).where(Product.is_active.is_(True))) or 0
        )
        logs = list(
            self.db.scalars(
                select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(10)
            ).all()
        )

        active_pets = int(pet_counts.get(PetStatus.ACTIVE, 0))
        missing_pets = int(pet_counts.get(PetStatus.MISSING, 0))
        recovered_pets = int(pet_counts.get(PetStatus.RECOVERED, 0))
        archived_pets = int(pet_counts.get(PetStatus.ARCHIVED, 0))

        active_qr = int(qr_counts.get(QRTagStatus.ACTIVE, 0))
        inactive_qr = sum(int(v) for k, v in qr_counts.items() if k != QRTagStatus.ACTIVE)

        return AdminDashboardResponse(
            total_users=total_users,
            active_users=active_users,
            total_pets=active_pets + missing_pets + recovered_pets + archived_pets,
            active_pets=active_pets,
            missing_pets=missing_pets,
            recovered_pets=recovered_pets,
            archived_pets=archived_pets,
            active_qr_tags=active_qr,
            inactive_or_revoked_qr_tags=inactive_qr,
            total_scans=total_scans,
            total_contact_clicks=total_clicks,
            total_found_reports=total_reports,
            open_found_reports=open_reports,
            active_products=active_products,
            recent_audit_logs=[AdminAuditLogRead.model_validate(log) for log in logs],
        )

    def list_pets(
        self,
        *,
        search: str | None = None,
        status: PetStatus | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[AdminPetItem], int]:
        qr_subq = (
            select(QRTag.pet_id, func.count(QRTag.id).label("qr_count"))
            .where(QRTag.status == QRTagStatus.ACTIVE)
            .group_by(QRTag.pet_id)
            .subquery()
        )
        filters = []
        if status is not None:
            filters.append(Pet.status == status)
        if search:
            pat = f"%{search.strip()}%"
            filters.append(or_(Pet.name.ilike(pat), Pet.breed.ilike(pat), User.email.ilike(pat)))

        total = int(
            self.db.scalar(
                select(func.count(Pet.id)).join(User, Pet.owner_id == User.id).where(*filters)
            )
            or 0
        )
        rows = self.db.execute(
            select(Pet, User, func.coalesce(qr_subq.c.qr_count, 0))
            .join(User, Pet.owner_id == User.id)
            .outerjoin(qr_subq, Pet.id == qr_subq.c.pet_id)
            .where(*filters)
            .order_by(Pet.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()

        items = [
            AdminPetItem(
                id=pet.id,
                name=pet.name,
                species=pet.species,
                breed=pet.breed,
                status=pet.status,
                owner_id=owner.id,
                owner_name=owner.full_name,
                owner_email=owner.email,
                active_qr_count=int(qr_count),
                created_at=pet.created_at,
            )
            for pet, owner, qr_count in rows
        ]
        return items, total

    def archive_pet(
        self, actor: User, pet_id: UUID, reason: str | None, ip_address: str | None
    ) -> Pet:
        pet = self.db.get(Pet, pet_id)
        if pet is None:
            raise NotFoundError("Pet not found.", code="PET_NOT_FOUND")
        prev = pet.status
        pet.status = PetStatus.ARCHIVED
        pet.archived_at = datetime.now(UTC)
        self._audit(
            actor,
            "PET_ARCHIVED",
            "pet",
            str(pet.id),
            {"previous_status": prev.value, "reason": reason},
            ip_address,
        )
        self.db.commit()
        self.db.refresh(pet)
        return pet

    def list_qr_tags(
        self,
        *,
        search: str | None = None,
        status: QRTagStatus | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[AdminQRTagItem], int]:
        filters = []
        if status is not None:
            filters.append(QRTag.status == status)
        if search:
            pat = f"%{search.strip()}%"
            filters.append(or_(Pet.name.ilike(pat), User.email.ilike(pat), QRTag.label.ilike(pat)))

        total = int(
            self.db.scalar(
                select(func.count(QRTag.id))
                .join(Pet, QRTag.pet_id == Pet.id)
                .join(User, Pet.owner_id == User.id)
                .where(*filters)
            )
            or 0
        )
        rows = self.db.execute(
            select(QRTag, Pet, User)
            .join(Pet, QRTag.pet_id == Pet.id)
            .join(User, Pet.owner_id == User.id)
            .where(*filters)
            .order_by(QRTag.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()

        items = [
            AdminQRTagItem(
                id=tag.id,
                pet_id=pet.id,
                pet_name=pet.name,
                owner_email=owner.email,
                masked_token=mask_token(tag.public_token),
                label=tag.label,
                status=tag.status,
                created_at=tag.created_at,
                revoked_at=tag.revoked_at,
            )
            for tag, pet, owner in rows
        ]
        return items, total

    def revoke_qr_tag(
        self, actor: User, tag_id: UUID, reason: str | None, ip_address: str | None
    ) -> QRTag:
        tag = self.db.get(QRTag, tag_id)
        if tag is None:
            raise NotFoundError("QR tag not found.", code="QR_TAG_NOT_FOUND")
        prev = tag.status
        tag.status = QRTagStatus.REVOKED
        tag.revoked_at = datetime.now(UTC)
        self._audit(
            actor,
            "QR_TAG_REVOKED",
            "qr_tag",
            str(tag.id),
            {
                "previous_status": prev.value,
                "masked_token": mask_token(tag.public_token),
                "reason": reason,
            },
            ip_address,
        )
        self.db.commit()
        self.db.refresh(tag)
        return tag

    def list_reports(
        self,
        *,
        status: FoundReportStatus | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> tuple[list[AdminFoundReportItem], int]:
        filters = []
        if status is not None:
            filters.append(FoundReport.status == status)

        total = int(self.db.scalar(select(func.count(FoundReport.id)).where(*filters)) or 0)
        rows = self.db.execute(
            select(FoundReport, Pet, User)
            .join(Pet, FoundReport.pet_id == Pet.id)
            .join(User, Pet.owner_id == User.id)
            .where(*filters)
            .order_by(FoundReport.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).all()

        items = [
            AdminFoundReportItem(
                id=rep.id,
                pet_id=pet.id,
                pet_name=pet.name,
                owner_email=owner.email,
                finder_name=rep.finder_name,
                finder_phone=rep.finder_phone,
                finder_email=rep.finder_email,
                message=rep.message,
                location_description=rep.location_description,
                latitude=float(rep.latitude) if rep.latitude is not None else None,
                longitude=float(rep.longitude) if rep.longitude is not None else None,
                location_consent=rep.location_consent,
                status=rep.status,
                created_at=rep.created_at,
            )
            for rep, pet, owner in rows
        ]
        return items, total

    def moderate_report(
        self,
        actor: User,
        report_id: UUID,
        new_status: FoundReportStatus,
        reason: str | None,
        ip_address: str | None,
    ) -> FoundReport:
        report = self.db.get(FoundReport, report_id)
        if report is None:
            raise NotFoundError("Found report not found.", code="REPORT_NOT_FOUND")
        prev = report.status
        report.status = new_status
        self._audit(
            actor,
            "FOUND_REPORT_MODERATED",
            "found_report",
            str(report.id),
            {"previous_status": prev.value, "new_status": new_status.value, "reason": reason},
            ip_address,
        )
        self.db.commit()
        self.db.refresh(report)
        return report

    def list_audit_logs(
        self, *, page: int = 1, page_size: int = 30
    ) -> tuple[list[AdminAuditLog], int]:
        total = int(self.db.scalar(select(func.count(AdminAuditLog.id))) or 0)
        logs = list(
            self.db.scalars(
                select(AdminAuditLog)
                .order_by(AdminAuditLog.created_at.desc())
                .offset((page - 1) * page_size)
                .limit(page_size)
            ).all()
        )
        return logs, total

    def get_analytics(self, *, window_days: int = 14) -> AdminAnalyticsResponse:
        now = datetime.now(UTC)
        start_date = (now - timedelta(days=window_days - 1)).date()
        start_dt = datetime(start_date.year, start_date.month, start_date.day, tzinfo=UTC)
        day_keys = [(start_date + timedelta(days=i)).isoformat() for i in range(window_days)]

        def _daily_series(rows: list[tuple[Any, Any]]) -> list[DailyMetricPoint]:
            buckets = {str(day)[:10]: int(cnt) for day, cnt in rows}
            return [DailyMetricPoint(date=d, count=buckets.get(d, 0)) for d in day_keys]

        reg_rows = self.db.execute(
            select(func.date_trunc("day", User.created_at).label("d"), func.count(User.id))
            .where(User.deleted_at.is_(None), User.created_at >= start_dt)
            .group_by("d")
        ).all()
        scan_rows = self.db.execute(
            select(
                func.date_trunc("day", ScanEvent.scanned_at).label("d"), func.count(ScanEvent.id)
            )
            .where(ScanEvent.event_type == ScanEventType.SCAN, ScanEvent.scanned_at >= start_dt)
            .group_by("d")
        ).all()
        rep_rows = self.db.execute(
            select(
                func.date_trunc("day", FoundReport.created_at).label("d"),
                func.count(FoundReport.id),
            )
            .where(FoundReport.created_at >= start_dt)
            .group_by("d")
        ).all()

        event_counts = dict(
            self.db.execute(
                select(ScanEvent.event_type, func.count(ScanEvent.id)).group_by(
                    ScanEvent.event_type
                )
            ).all()
        )
        total_scans = int(event_counts.get(ScanEventType.SCAN, 0))
        call_clicks = int(event_counts.get(ScanEventType.CALL_CLICK, 0))
        wa_clicks = int(event_counts.get(ScanEventType.WHATSAPP_CLICK, 0))
        form_opens = int(event_counts.get(ScanEventType.FOUND_FORM_OPEN, 0))
        total_reports = int(self.db.scalar(select(func.count(FoundReport.id))) or 0)

        missing_count = int(
            self.db.scalar(select(func.count(Pet.id)).where(Pet.status == PetStatus.MISSING)) or 0
        )
        recovered_count = int(
            self.db.scalar(select(func.count(Pet.id)).where(Pet.status == PetStatus.RECOVERED)) or 0
        )
        total_cases = missing_count + recovered_count

        recovery_rate = round((recovered_count / total_cases) * 100, 1) if total_cases > 0 else None
        contact_rate = (
            round(((call_clicks + wa_clicks) / total_scans) * 100, 1) if total_scans > 0 else None
        )

        return AdminAnalyticsResponse(
            window_days=window_days,
            registrations_by_day=_daily_series(list(reg_rows)),
            scans_by_day=_daily_series(list(scan_rows)),
            found_reports_by_day=_daily_series(list(rep_rows)),
            total_scans=total_scans,
            call_clicks=call_clicks,
            whatsapp_clicks=wa_clicks,
            found_form_opens=form_opens,
            total_found_reports=total_reports,
            missing_or_recovered_cases=total_cases,
            recovered_cases=recovered_count,
            recovery_rate_percent=recovery_rate,
            contact_click_rate_percent=contact_rate,
            data_note=(
                "Contact click rate counts Call/WhatsApp button clicks divided by recorded QR "
                "scans. Clicks do not confirm a completed call or delivered message. Commerce / "
                "revenue metrics are deferred until the payment milestone."
            ),
        )


def total_pages_for(total: int, page_size: int) -> int:
    return max(1, math.ceil(total / page_size)) if total > 0 else 1
