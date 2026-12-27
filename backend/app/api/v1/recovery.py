from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.pet import PetRead
from app.schemas.recovery import (
    FoundReportRead,
    FoundReportStatusUpdate,
    LostModeRequest,
    RecoveredRequest,
    ScanSummaryResponse,
)
from app.services.recovery_service import RecoveryService

router = APIRouter(prefix="/pets", tags=["Recovery"])


@router.post("/{pet_id}/lost", response_model=PetRead, summary="Activate lost mode for a pet")
def activate_lost_mode(
    pet_id: UUID,
    payload: LostModeRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    pet = RecoveryService(db).activate_lost_mode(pet_id, current_user, payload or LostModeRequest())
    return PetRead.model_validate(pet)


@router.post("/{pet_id}/recovered", response_model=PetRead, summary="Mark a pet as recovered")
def mark_pet_recovered(
    pet_id: UUID,
    payload: RecoveredRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    pet = RecoveryService(db).mark_recovered(pet_id, current_user, payload or RecoveredRequest())
    return PetRead.model_validate(pet)


@router.get("/{pet_id}/scans", response_model=ScanSummaryResponse, summary="Scan & contact history")
def get_pet_scans(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ScanSummaryResponse:
    return RecoveryService(db).get_scan_summary(pet_id, current_user)


@router.get(
    "/{pet_id}/recovery-reports",
    response_model=list[FoundReportRead],
    summary="List found-pet reports for a pet",
)
def list_recovery_reports(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[FoundReportRead]:
    reports = RecoveryService(db).list_reports(pet_id, current_user)
    return [FoundReportRead.model_validate(r) for r in reports]


@router.get(
    "/{pet_id}/recovery-reports/{report_id}",
    response_model=FoundReportRead,
    summary="Get a single found-pet report",
)
def get_recovery_report(
    pet_id: UUID,
    report_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoundReportRead:
    report = RecoveryService(db).get_report(pet_id, report_id, current_user)
    return FoundReportRead.model_validate(report)


@router.patch(
    "/{pet_id}/recovery-reports/{report_id}",
    response_model=FoundReportRead,
    summary="Update found-pet report status",
)
def update_recovery_report_status(
    pet_id: UUID,
    report_id: UUID,
    payload: FoundReportStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FoundReportRead:
    report = RecoveryService(db).update_report_status(pet_id, report_id, current_user, payload)
    return FoundReportRead.model_validate(report)
