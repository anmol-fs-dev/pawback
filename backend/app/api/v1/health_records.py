from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.health import (
    DewormingCreate,
    DewormingRead,
    DewormingUpdate,
    HealthReminderCreate,
    HealthReminderRead,
    HealthReminderUpdate,
    PetHealthOverview,
    VaccinationCreate,
    VaccinationRead,
    VaccinationUpdate,
)
from app.services.health_service import HealthService

router = APIRouter(tags=["Pawback Health — Vaccinations, Deworming & Reminders"])


@router.get(
    "/pets/{pet_id}/health/overview",
    response_model=PetHealthOverview,
    summary="Pet health overview including upcoming/overdue reminders and timeline",
)
def get_health_overview(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetHealthOverview:
    return HealthService(db).get_pet_health_overview(pet_id, current_user)


@router.get(
    "/pets/{pet_id}/vaccinations",
    response_model=list[VaccinationRead],
    summary="List vaccination records for a pet (requires view_health permission)",
)
def list_vaccinations(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[VaccinationRead]:
    return HealthService(db).list_vaccinations(pet_id, current_user)


@router.post(
    "/pets/{pet_id}/vaccinations",
    response_model=VaccinationRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add an owner-reported vaccination record (auto-creates reminder if next due date set)",
)
def create_vaccination(
    pet_id: UUID,
    payload: VaccinationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VaccinationRead:
    return HealthService(db).create_vaccination(pet_id, current_user, payload)


@router.patch(
    "/pets/{pet_id}/vaccinations/{record_id}",
    response_model=VaccinationRead,
    summary="Edit a vaccination record",
)
def update_vaccination(
    pet_id: UUID,
    record_id: UUID,
    payload: VaccinationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VaccinationRead:
    return HealthService(db).update_vaccination(pet_id, record_id, current_user, payload)


@router.delete(
    "/pets/{pet_id}/vaccinations/{record_id}",
    response_model=MessageResponse,
    summary="Archive a vaccination record",
)
def archive_vaccination(
    pet_id: UUID,
    record_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    HealthService(db).archive_vaccination(pet_id, record_id, current_user)
    return MessageResponse(message="Vaccination record archived.")


@router.get(
    "/pets/{pet_id}/deworming",
    response_model=list[DewormingRead],
    summary="List deworming records for a pet (requires view_health permission)",
)
def list_deworming(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DewormingRead]:
    return HealthService(db).list_deworming(pet_id, current_user)


@router.post(
    "/pets/{pet_id}/deworming",
    response_model=DewormingRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add an owner-reported deworming record",
)
def create_deworming(
    pet_id: UUID,
    payload: DewormingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DewormingRead:
    return HealthService(db).create_deworming(pet_id, current_user, payload)


@router.patch(
    "/pets/{pet_id}/deworming/{record_id}",
    response_model=DewormingRead,
    summary="Edit a deworming record",
)
def update_deworming(
    pet_id: UUID,
    record_id: UUID,
    payload: DewormingUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DewormingRead:
    return HealthService(db).update_deworming(pet_id, record_id, current_user, payload)


@router.delete(
    "/pets/{pet_id}/deworming/{record_id}",
    response_model=MessageResponse,
    summary="Archive a deworming record",
)
def archive_deworming(
    pet_id: UUID,
    record_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    HealthService(db).archive_deworming(pet_id, record_id, current_user)
    return MessageResponse(message="Deworming record archived.")


@router.get(
    "/health-reminders",
    response_model=list[HealthReminderRead],
    summary="List health reminders across the user's pets or for one pet",
)
def list_reminders(
    pet_id: UUID | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[HealthReminderRead]:
    return HealthService(db).list_reminders(current_user, pet_id=pet_id)


@router.post(
    "/pets/{pet_id}/health-reminders",
    response_model=HealthReminderRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a manual health reminder for a pet",
)
def create_reminder(
    pet_id: UUID,
    payload: HealthReminderCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HealthReminderRead:
    return HealthService(db).create_reminder(pet_id, current_user, payload)


@router.patch(
    "/health-reminders/{reminder_id}",
    response_model=HealthReminderRead,
    summary="Complete, reschedule, or dismiss a health reminder",
)
def update_reminder(
    reminder_id: UUID,
    payload: HealthReminderUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HealthReminderRead:
    return HealthService(db).update_reminder(reminder_id, current_user, payload)
