from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.rate_limit import rate_limit_dependency
from app.db.session import get_db
from app.schemas.qr import PublicPetLookupResponse
from app.schemas.recovery import (
    EventRecordedResponse,
    FoundReportCreate,
    FoundReportPublicReceipt,
    PublicContactEventRequest,
    PublicScanEventRequest,
)
from app.services.qr_service import QRService
from app.services.recovery_service import RecoveryService

router = APIRouter(prefix="/public", tags=["Public Recovery"])


@router.get(
    "/pets/{token}",
    response_model=PublicPetLookupResponse,
    dependencies=[Depends(rate_limit_dependency("public_qr", limit=60, window_seconds=60))],
    summary="Resolve a public QR token without authentication",
)
def resolve_public_pet(
    token: str,
    db: Session = Depends(get_db),
) -> PublicPetLookupResponse:
    return QRService(db).resolve_public_token(token)


@router.post(
    "/pets/{token}/scan",
    response_model=EventRecordedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit_dependency("public_scan", limit=30, window_seconds=60))],
    summary="Record a valid QR scan event (deduplicated per session)",
)
def record_public_scan(
    token: str,
    payload: PublicScanEventRequest | None = None,
    db: Session = Depends(get_db),
) -> EventRecordedResponse:
    return RecoveryService(db).record_scan_event(token, payload or PublicScanEventRequest())


@router.post(
    "/pets/{token}/contact-event",
    response_model=EventRecordedResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit_dependency("public_contact", limit=30, window_seconds=60))],
    summary="Record a call, WhatsApp, or found-form click event",
)
def record_public_contact_event(
    token: str,
    payload: PublicContactEventRequest,
    db: Session = Depends(get_db),
) -> EventRecordedResponse:
    return RecoveryService(db).record_contact_event(token, payload)


@router.post(
    "/pets/{token}/found-reports",
    response_model=FoundReportPublicReceipt,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_dependency("found_report", limit=10, window_seconds=60))],
    summary="Submit a found-pet report without authentication",
)
def submit_found_report(
    token: str,
    payload: FoundReportCreate,
    db: Session = Depends(get_db),
) -> FoundReportPublicReceipt:
    return RecoveryService(db).submit_found_report(token, payload)
