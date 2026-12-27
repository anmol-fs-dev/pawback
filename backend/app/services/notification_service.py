import logging
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.recovery import Notification, NotificationChannel, NotificationStatus
from app.repositories.recovery_repo import RecoveryRepository
from app.services import email_service
from app.services.email_service import EmailProvider

logger = logging.getLogger("app.notifications")


class NotificationService:
    """Persists idempotent notification records and dispatches emails safely.

    Delivery failures never abort core recovery writes (found reports, lost mode).
    Private contact details are never written to application logs (PRD §7.25).
    """

    def __init__(self, db: Session, provider: EmailProvider | None = None) -> None:
        self.db = db
        self.repo = RecoveryRepository(db)
        self.provider = provider or email_service.get_email_provider()
        self.settings = get_settings()

    def queue_email(
        self,
        *,
        user_id: UUID,
        recipient_email: str,
        event_type: str,
        subject: str,
        idempotency_key: str,
    ) -> Notification | None:
        """Create a PENDING notification row inside the caller's transaction (idempotent)."""
        if self.repo.get_notification_by_key(idempotency_key) is not None:
            return None
        row = Notification(
            user_id=user_id,
            event_type=event_type,
            channel=NotificationChannel.EMAIL,
            recipient=recipient_email,
            subject=subject,
            idempotency_key=idempotency_key,
            status=NotificationStatus.PENDING,
        )
        return self.repo.add_notification(row)

    def dispatch_email(self, notification: Notification | None, *, body_text: str) -> None:
        """Attempt email delivery and record SENT or FAILED with retry metadata."""
        if notification is None:
            return
        now = datetime.now(UTC)
        try:
            self.provider.send_email(
                to=notification.recipient,
                subject=notification.subject,
                body_text=body_text,
            )
            notification.status = NotificationStatus.SENT
            notification.sent_at = now
            notification.failure_reason = None
            notification.next_retry_at = None
            logger.info(
                "Notification dispatched id=%s event=%s channel=%s",
                notification.id,
                notification.event_type,
                notification.channel.value,
            )
        except Exception as exc:
            notification.status = NotificationStatus.FAILED
            notification.retry_count += 1
            notification.failure_reason = str(exc)[:500]
            notification.next_retry_at = now + timedelta(minutes=5 * notification.retry_count)
            logger.warning(
                "Notification delivery failed id=%s event=%s retry_count=%s",
                notification.id,
                notification.event_type,
                notification.retry_count,
            )
        self.db.commit()
