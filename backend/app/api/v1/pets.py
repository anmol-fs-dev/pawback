from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.exceptions import AppException
from app.db.session import get_db
from app.models.pet import PetSpecies, PetStatus
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.pet import (
    EmergencyContactCreate,
    EmergencyContactRead,
    EmergencyContactUpdate,
    PetCreate,
    PetRead,
    PetSummary,
    PetUpdate,
)
from app.services.pet_identity_service import resolve_pet_access
from app.services.pet_service import PetService

router = APIRouter(prefix="/pets", tags=["Pets"])


@router.post(
    "",
    response_model=PetRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new pet profile",
)
def create_pet(
    payload: PetCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    pet = PetService(db).create_pet(current_user, payload)
    return PetRead.model_validate(pet)


@router.get("", response_model=list[PetSummary], summary="List current owner's pets")
def list_my_pets(
    search: str | None = Query(default=None, max_length=100),
    species: PetSpecies | None = Query(default=None),
    pet_status: PetStatus | None = Query(default=None, alias="status"),
    include_archived: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PetSummary]:
    return PetService(db).list_pets(
        current_user,
        search=search,
        species=species,
        status=pet_status,
        include_archived=include_archived,
    )


@router.get("/{pet_id}", response_model=PetRead, summary="Get a pet profile by ID")
def get_pet(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    pet = PetService(db).get_pet(pet_id, current_user)
    read = PetRead.model_validate(pet)
    access = resolve_pet_access(db, pet, current_user)
    # Redact legacy flat private health fields if caller lacks can_view_health OR
    # ownership transferred without include_health_history consent (non-destructive).
    hide_health = (
        access is None
        or not access.can_view_health
        or pet.health_history_restricted_before is not None
    )
    if hide_health:
        read.medical_notes = None
        read.allergies = None
        read.medication = None
        read.dietary_restrictions = None
        read.dietary_restrictions_notes = None
        read.behaviour_notes = None
    return read


@router.put("/{pet_id}", response_model=PetRead, summary="Update a pet profile")
def update_pet(
    pet_id: UUID,
    payload: PetUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    pet = PetService(db).update_pet(pet_id, current_user, payload)
    return PetRead.model_validate(pet)


@router.delete(
    "/{pet_id}",
    response_model=PetRead,
    summary="Archive a pet profile (soft delete, preserves history)",
)
def archive_pet(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    pet = PetService(db).archive_pet(pet_id, current_user)
    return PetRead.model_validate(pet)


@router.post(
    "/{pet_id}/photo",
    response_model=PetRead,
    summary="Upload or replace a pet photograph (stored in Supabase Storage)",
)
async def upload_pet_photo(
    pet_id: UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetRead:
    allowed_types = {"image/jpeg", "image/png", "image/webp", "image/jpg"}
    if file.content_type and file.content_type.lower() not in allowed_types:
        raise AppException(
            "Unsupported file type. Please upload a JPEG, PNG, or WebP image.",
            code="INVALID_MIME_TYPE",
            status_code=400,
        )
    max_bytes = get_settings().max_photo_size_mb * 1024 * 1024
    # Read up to max_bytes + 1 so oversized uploads are rejected cleanly without loading huge files.
    data = await file.read(max_bytes + 1)
    pet = PetService(db).upload_pet_photo(pet_id, current_user, data)
    return PetRead.model_validate(pet)


@router.post(
    "/{pet_id}/contacts",
    response_model=EmergencyContactRead,
    status_code=status.HTTP_201_CREATED,
    summary="Add an emergency contact to a pet",
)
def add_emergency_contact(
    pet_id: UUID,
    payload: EmergencyContactCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EmergencyContactRead:
    contact = PetService(db).add_contact(pet_id, current_user, payload)
    return EmergencyContactRead.model_validate(contact)


@router.get(
    "/{pet_id}/contacts",
    response_model=list[EmergencyContactRead],
    summary="List emergency contacts for a pet",
)
def list_emergency_contacts(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[EmergencyContactRead]:
    contacts = PetService(db).list_contacts(pet_id, current_user)
    return [EmergencyContactRead.model_validate(c) for c in contacts]


@router.put(
    "/{pet_id}/contacts/{contact_id}",
    response_model=EmergencyContactRead,
    summary="Update an emergency contact",
)
def update_emergency_contact(
    pet_id: UUID,
    contact_id: UUID,
    payload: EmergencyContactUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> EmergencyContactRead:
    contact = PetService(db).update_contact(pet_id, contact_id, current_user, payload)
    return EmergencyContactRead.model_validate(contact)


@router.delete(
    "/{pet_id}/contacts/{contact_id}",
    response_model=MessageResponse,
    summary="Remove an emergency contact",
)
def delete_emergency_contact(
    pet_id: UUID,
    contact_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    PetService(db).delete_contact(pet_id, contact_id, current_user)
    return MessageResponse(message="Emergency contact removed.")
