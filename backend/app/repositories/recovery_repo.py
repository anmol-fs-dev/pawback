from datetime import datetime
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.pet import Pet
from app.models.recovery import (
    FoundReport,
    FoundReportStatus,
    LostStatusHistory,
    Notification,
    ScanEvent,
    ScanEventType,
)


class RecoveryRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def add_lost_history(self, row: LostStatusHistory) -> LostStatusHistory:
        self.db.add(row)
        self.db.flush()
        return row

    def list_lost_history(self, pet_id: UUID) -> list[LostStatusHistory]:
        stmt = (
            select(LostStatusHistory)
            .where(LostStatusHistory.pet_id == pet_id)
            .order_by(LostStatusHistory.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def has_recent_scan(
        self,
        *,
        qr_tag_id: UUID,
        event_type: ScanEventType,
        anonymous_session_id: str | None,
        since: datetime,
    ) -> bool:
        if not anonymous_session_id:
            return False
        stmt = select(func.count(ScanEvent.id)).where(
            ScanEvent.qr_tag_id == qr_tag_id,
            ScanEvent.event_type == event_type,
            ScanEvent.anonymous_session_id == anonymous_session_id,
            ScanEvent.scanned_at >= since,
        )
        return int(self.db.scalar(stmt) or 0) > 0

    def add_scan_event(self, event: ScanEvent) -> ScanEvent:
        self.db.add(event)
        self.db.flush()
        return event

    def count_events_by_type(self, pet_id: UUID) -> dict[ScanEventType, int]:
        stmt = (
            select(ScanEvent.event_type, func.count(ScanEvent.id))
            .where(ScanEvent.pet_id == pet_id)
            .group_by(ScanEvent.event_type)
        )
        return {row[0]: int(row[1]) for row in self.db.execute(stmt).all()}

    def last_scanned_at(self, pet_id: UUID) -> datetime | None:
        stmt = select(func.max(ScanEvent.scanned_at)).where(
            ScanEvent.pet_id == pet_id,
            ScanEvent.event_type == ScanEventType.SCAN,
        )
        return self.db.scalar(stmt)

    def list_recent_events(self, pet_id: UUID, *, limit: int = 50) -> list[ScanEvent]:
        stmt = (
            select(ScanEvent)
            .where(ScanEvent.pet_id == pet_id)
            .order_by(ScanEvent.scanned_at.desc())
            .limit(limit)
        )
        return list(self.db.scalars(stmt).all())

    def count_scans_for_owner(self, owner_id: UUID) -> int:
        stmt = (
            select(func.count(ScanEvent.id))
            .join(Pet, ScanEvent.pet_id == Pet.id)
            .where(Pet.owner_id == owner_id, ScanEvent.event_type == ScanEventType.SCAN)
        )
        return int(self.db.scalar(stmt) or 0)

    def add_found_report(self, report: FoundReport) -> FoundReport:
        self.db.add(report)
        self.db.flush()
        return report

    def get_found_report(self, report_id: UUID, pet_id: UUID) -> FoundReport | None:
        stmt = select(FoundReport).where(
            FoundReport.id == report_id,
            FoundReport.pet_id == pet_id,
        )
        return self.db.scalar(stmt)

    def list_found_reports(self, pet_id: UUID) -> list[FoundReport]:
        stmt = (
            select(FoundReport)
            .where(FoundReport.pet_id == pet_id)
            .order_by(FoundReport.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def count_open_reports_for_owner(self, owner_id: UUID) -> int:
        stmt = (
            select(func.count(FoundReport.id))
            .join(Pet, FoundReport.pet_id == Pet.id)
            .where(
                Pet.owner_id == owner_id,
                FoundReport.status.in_([FoundReportStatus.NEW, FoundReportStatus.CONTACTED]),
            )
        )
        return int(self.db.scalar(stmt) or 0)

    def get_notification_by_key(self, key: str) -> Notification | None:
        stmt = select(Notification).where(Notification.idempotency_key == key)
        return self.db.scalar(stmt)

    def add_notification(self, notification: Notification) -> Notification:
        self.db.add(notification)
        self.db.flush()
        return notification
