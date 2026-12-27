from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppException, ForbiddenError, NotFoundError
from app.models.pet import Pet, PetStatus
from app.models.qr import QRTag, QRTagStatus
from app.models.recovery import (
    FoundReport,
    FoundReportStatus,
    LostStatusHistory,
    ScanEvent,
    ScanEventType,
)
from app.models.user import User, UserRole
from app.repositories.pet_repo import PetRepository
from app.repositories.qr_repo import QRTagRepository
from app.repositories.recovery_repo import RecoveryRepository
from app.repositories.user_repo import UserRepository
from app.schemas.recovery import (
    EventRecordedResponse,
    FoundReportCreate,
    FoundReportPublicReceipt,
    FoundReportStatusUpdate,
    LostModeRequest,
    LostStatusHistoryRead,
    PublicContactEventRequest,
    PublicScanEventRequest,
    RecoveredRequest,
    ScanEventRead,
    ScanSummaryResponse,
)
from app.services.notification_service import NotificationService

SCAN_DEDUP_SECONDS = 60
MISSING_SCAN_ALERT_COOLDOWN_MINUTES = 30


class RecoveryService:
    def __init__(self, db: Session, notifier: NotificationService | None = None) -> None:
        self.db = db
        self.pets = PetRepository(db)
        self.tags = QRTagRepository(db)
        self.users = UserRepository(db)
        self.repo = RecoveryRepository(db)
        self.notifier = notifier or NotificationService(db)
        self.settings = get_settings()

    def _get_authorized_pet(
        self, pet_id: UUID, actor: User, *, allow_support_read: bool = False
    ) -> Pet:
        pet = self.pets.get_by_id(pet_id)
        if pet is None:
            raise NotFoundError("Pet profile not found.", code="PET_NOT_FOUND")
        if pet.owner_id == actor.id or actor.role == UserRole.ADMIN:
            return pet
        if allow_support_read and actor.role == UserRole.SUPPORT:
            return pet
        raise ForbiddenError("You do not have permission to access this pet's recovery records.")

    def _get_active_tag_and_pet(self, token: str) -> tuple[QRTag, Pet] | None:
        tag = self.tags.get_by_token(token.strip(), with_pet=True)
        if tag is None or tag.status != QRTagStatus.ACTIVE:
            return None
        pet = tag.pet
        if pet is None or pet.status == PetStatus.ARCHIVED:
            return None
        return tag, pet

    def activate_lost_mode(self, pet_id: UUID, actor: User, payload: LostModeRequest) -> Pet:
        pet = self._get_authorized_pet(pet_id, actor)
        if pet.status == PetStatus.ARCHIVED:
            raise AppException(
                "Cannot activate lost mode on an archived pet profile.",
                code="PET_ARCHIVED",
                status_code=400,
            )

        previous = pet.status
        pet.status = PetStatus.MISSING
        if payload.missing_pet_instructions is not None:
            pet.missing_pet_instructions = payload.missing_pet_instructions.strip() or None

        history = LostStatusHistory(
            pet_id=pet.id,
            changed_by_user_id=actor.id,
            previous_status=previous,
            new_status=PetStatus.MISSING,
            note=(payload.note or "").strip() or None,
        )
        self.repo.add_lost_history(history)

        owner = self.users.get_by_id(pet.owner_id)
        notification = None
        if owner and owner.email:
            notification = self.notifier.queue_email(
                user_id=owner.id,
                recipient_email=owner.email,
                event_type="LOST_MODE_ACTIVATED",
                subject=f"Lost Mode activated for {pet.name}",
                idempotency_key=f"lost:{pet.id}:{history.id}",
            )
        self.db.commit()

        if notification:
            link = f"{self.settings.frontend_url}/dashboard/pets/{pet.id}/recovery"
            self.notifier.dispatch_email(
                notification,
                body_text=(
                    f"Lost Mode is now active for {pet.name}. Their public QR page displays a "
                    f"prominent missing alert and invites finders to report sightings.\n\n"
                    f"Track scans and found reports: {link}"
                ),
            )
        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def mark_recovered(self, pet_id: UUID, actor: User, payload: RecoveredRequest) -> Pet:
        pet = self._get_authorized_pet(pet_id, actor)
        if pet.status == PetStatus.ARCHIVED:
            raise AppException(
                "Cannot mark an archived pet profile as recovered.",
                code="PET_ARCHIVED",
                status_code=400,
            )

        previous = pet.status
        pet.status = PetStatus.RECOVERED
        history = LostStatusHistory(
            pet_id=pet.id,
            changed_by_user_id=actor.id,
            previous_status=previous,
            new_status=PetStatus.RECOVERED,
            note=(payload.note or "").strip() or None,
        )
        self.repo.add_lost_history(history)

        owner = self.users.get_by_id(pet.owner_id)
        notification = None
        if owner and owner.email:
            notification = self.notifier.queue_email(
                user_id=owner.id,
                recipient_email=owner.email,
                event_type="PET_RECOVERED",
                subject=f"Wonderful news — {pet.name} is marked Recovered!",
                idempotency_key=f"recovered:{pet.id}:{history.id}",
            )
        self.db.commit()

        if notification:
            self.notifier.dispatch_email(
                notification,
                body_text=(
                    f"{pet.name} has been marked as RECOVERED. "
                    "Your historical scan and report records remain safely archived."
                ),
            )
        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def record_scan_event(
        self, token: str, payload: PublicScanEventRequest
    ) -> EventRecordedResponse:
        resolved = self._get_active_tag_and_pet(token)
        if resolved is None:
            return EventRecordedResponse(recorded=False, deduplicated=False)
        tag, pet = resolved

        now = datetime.now(UTC)
        dedup_since = now - timedelta(seconds=SCAN_DEDUP_SECONDS)
        if self.repo.has_recent_scan(
            qr_tag_id=tag.id,
            event_type=ScanEventType.SCAN,
            anonymous_session_id=payload.anonymous_session_id,
            since=dedup_since,
        ):
            return EventRecordedResponse(recorded=False, deduplicated=True)

        self.repo.add_scan_event(
            ScanEvent(
                pet_id=pet.id,
                qr_tag_id=tag.id,
                event_type=ScanEventType.SCAN,
                scanned_at=now,
                anonymous_session_id=payload.anonymous_session_id,
                approximate_location=(payload.approximate_location or "").strip() or None,
            )
        )

        # Notify owner only when pet is actively marked MISSING (with cooldown dedup).
        notification = None
        if pet.status == PetStatus.MISSING:
            owner = self.users.get_by_id(pet.owner_id)
            if owner and owner.email:
                bucket = int(now.timestamp() // (MISSING_SCAN_ALERT_COOLDOWN_MINUTES * 60))
                sess = payload.anonymous_session_id or "anon"
                notification = self.notifier.queue_email(
                    user_id=owner.id,
                    recipient_email=owner.email,
                    event_type="MISSING_PET_SCANNED",
                    subject=f"Alert: {pet.name}'s QR tag was just scanned!",
                    idempotency_key=f"scan-alert:{tag.id}:{sess}:{bucket}",
                )
        self.db.commit()

        if notification:
            link = f"{self.settings.frontend_url}/dashboard/pets/{pet.id}/recovery"
            self.notifier.dispatch_email(
                notification,
                body_text=(
                    f"Someone just scanned the QR tag for {pet.name} (status: MISSING).\n\n"
                    f"View scan activity and any found reports here: {link}"
                ),
            )

        return EventRecordedResponse(recorded=True, deduplicated=False)

    def record_contact_event(
        self, token: str, payload: PublicContactEventRequest
    ) -> EventRecordedResponse:
        resolved = self._get_active_tag_and_pet(token)
        if resolved is None:
            return EventRecordedResponse(recorded=False, deduplicated=False)
        tag, pet = resolved

        now = datetime.now(UTC)
        self.repo.add_scan_event(
            ScanEvent(
                pet_id=pet.id,
                qr_tag_id=tag.id,
                event_type=payload.event_type,
                scanned_at=now,
                anonymous_session_id=payload.anonymous_session_id,
            )
        )
        self.db.commit()
        return EventRecordedResponse(recorded=True, deduplicated=False)

    def submit_found_report(
        self, token: str, payload: FoundReportCreate
    ) -> FoundReportPublicReceipt:
        resolved = self._get_active_tag_and_pet(token)
        if resolved is None:
            raise AppException(
                "This QR tag is inactive or unavailable for reporting.",
                code="TAG_UNAVAILABLE",
                status_code=404,
            )
        tag, pet = resolved

        report = FoundReport(
            pet_id=pet.id,
            qr_tag_id=tag.id,
            finder_name=payload.finder_name,
            finder_phone=payload.finder_phone,
            finder_email=payload.finder_email,
            message=payload.message,
            location_description=(payload.location_description or "").strip() or None,
            latitude=payload.latitude if payload.location_consent else None,
            longitude=payload.longitude if payload.location_consent else None,
            location_consent=payload.location_consent,
            contact_consent=payload.contact_consent,
            status=FoundReportStatus.NEW,
        )
        self.repo.add_found_report(report)

        owner = self.users.get_by_id(pet.owner_id)
        notification = None
        if owner and owner.email:
            notification = self.notifier.queue_email(
                user_id=owner.id,
                recipient_email=owner.email,
                event_type="FOUND_REPORT_SUBMITTED",
                subject=f"New found-pet report for {pet.name}!",
                idempotency_key=f"found-report:{report.id}",
            )
        self.db.commit()

        # Email delivery is non-blocking for report persistence (PRD §7.25).
        if notification:
            link = f"{self.settings.frontend_url}/dashboard/pets/{pet.id}/recovery"
            location_note = "GPS location shared with consent." if report.location_consent else ""
            self.notifier.dispatch_email(
                notification,
                body_text=(
                    f"Good news! A finder submitted a found-pet report for {pet.name}. "
                    f"{location_note}\n\n"
                    f"Sign in to view the finder's message and contact details:\n{link}"
                ),
            )

        return FoundReportPublicReceipt(
            report_id=report.id,
            status=report.status,
            message=(
                f"Thank you for helping {pet.name}. Your report has been saved and an alert "
                "has been queued for the owner."
            ),
        )

    def get_scan_summary(self, pet_id: UUID, actor: User) -> ScanSummaryResponse:
        pet = self._get_authorized_pet(pet_id, actor, allow_support_read=True)
        counts = self.repo.count_events_by_type(pet.id)
        events = self.repo.list_recent_events(pet.id, limit=50)
        history = self.repo.list_lost_history(pet.id)
        return ScanSummaryResponse(
            total_scans=counts.get(ScanEventType.SCAN, 0),
            call_clicks=counts.get(ScanEventType.CALL_CLICK, 0),
            whatsapp_clicks=counts.get(ScanEventType.WHATSAPP_CLICK, 0),
            found_form_opens=counts.get(ScanEventType.FOUND_FORM_OPEN, 0),
            last_scanned_at=self.repo.last_scanned_at(pet.id),
            recent_events=[ScanEventRead.model_validate(e) for e in events],
            lost_status_history=[LostStatusHistoryRead.model_validate(h) for h in history],
        )

    def list_reports(self, pet_id: UUID, actor: User) -> list[FoundReport]:
        pet = self._get_authorized_pet(pet_id, actor, allow_support_read=True)
        return self.repo.list_found_reports(pet.id)

    def get_report(self, pet_id: UUID, report_id: UUID, actor: User) -> FoundReport:
        pet = self._get_authorized_pet(pet_id, actor, allow_support_read=True)
        report = self.repo.get_found_report(report_id, pet.id)
        if report is None:
            raise NotFoundError("Found report not found.", code="REPORT_NOT_FOUND")
        return report

    def update_report_status(
        self, pet_id: UUID, report_id: UUID, actor: User, payload: FoundReportStatusUpdate
    ) -> FoundReport:
        pet = self._get_authorized_pet(pet_id, actor)
        report = self.repo.get_found_report(report_id, pet.id)
        if report is None:
            raise NotFoundError("Found report not found.", code="REPORT_NOT_FOUND")
        report.status = payload.status
        self.db.commit()
        self.db.refresh(report)
        return report
