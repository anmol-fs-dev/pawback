from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.pet_identity import (
    OwnershipTransferCreate,
    OwnershipTransferRead,
    PetAccessSummary,
    PetCaregiverCreate,
    PetCaregiverRead,
    PetCaregiverUpdate,
    PetIdentityHistoryRead,
    SharedPetSummary,
)
from app.services.pet_identity_service import PetIdentityService

router = APIRouter(tags=["Pet Identity, Caregivers & Ownership"])


@router.get(
    "/pets/shared-with-me",
    response_model=list[SharedPetSummary],
    summary="List pets shared with the current user as an active caregiver",
)
def list_shared_pets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SharedPetSummary]:
    return PetIdentityService(db).list_shared_pets(current_user)


@router.get(
    "/pets/{pet_id}/access",
    response_model=PetAccessSummary,
    summary="Get effective access permissions for the current user on a pet",
)
def get_pet_access(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetAccessSummary:
    return PetIdentityService(db).get_access(pet_id, current_user)


@router.get(
    "/pets/{pet_id}/caregivers",
    response_model=list[PetCaregiverRead],
    summary="List caregivers and explicit permissions for a pet (owner only)",
)
def list_caregivers(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PetCaregiverRead]:
    return PetIdentityService(db).list_caregivers(pet_id, current_user)


@router.post(
    "/pets/{pet_id}/caregivers",
    response_model=PetCaregiverRead,
    status_code=status.HTTP_201_CREATED,
    summary="Grant explicit caregiver permissions on a pet (owner only)",
)
def add_caregiver(
    pet_id: UUID,
    payload: PetCaregiverCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetCaregiverRead:
    return PetIdentityService(db).add_caregiver(pet_id, current_user, payload)


@router.patch(
    "/pets/{pet_id}/caregivers/{caregiver_id}",
    response_model=PetCaregiverRead,
    summary="Update caregiver permissions (owner only)",
)
def update_caregiver(
    pet_id: UUID,
    caregiver_id: UUID,
    payload: PetCaregiverUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetCaregiverRead:
    return PetIdentityService(db).update_caregiver(pet_id, caregiver_id, current_user, payload)


@router.delete(
    "/pets/{pet_id}/caregivers/{caregiver_id}",
    response_model=PetCaregiverRead,
    summary="Revoke a caregiver's access immediately (owner only)",
)
def revoke_caregiver(
    pet_id: UUID,
    caregiver_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PetCaregiverRead:
    return PetIdentityService(db).revoke_caregiver(pet_id, caregiver_id, current_user)


@router.post(
    "/pets/{pet_id}/transfers",
    response_model=OwnershipTransferRead,
    status_code=status.HTTP_201_CREATED,
    summary="Initiate a safe two-step ownership transfer preserving permanent Pet ID",
)
def initiate_transfer(
    pet_id: UUID,
    payload: OwnershipTransferCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OwnershipTransferRead:
    return PetIdentityService(db).initiate_transfer(pet_id, current_user, payload)


@router.get(
    "/ownership-transfers",
    response_model=list[OwnershipTransferRead],
    summary="List incoming and outgoing ownership transfers for current user",
)
def list_ownership_transfers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OwnershipTransferRead]:
    return PetIdentityService(db).list_transfers_for_user(current_user)


@router.post(
    "/ownership-transfers/{transfer_id}/accept",
    response_model=OwnershipTransferRead,
    summary="Accept an incoming pet ownership transfer",
)
def accept_ownership_transfer(
    transfer_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OwnershipTransferRead:
    return PetIdentityService(db).accept_transfer(transfer_id, current_user)


@router.post(
    "/ownership-transfers/{transfer_id}/cancel",
    response_model=OwnershipTransferRead,
    summary="Decline (recipient) or cancel (sender) a pending ownership transfer",
)
def cancel_ownership_transfer(
    transfer_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OwnershipTransferRead:
    return PetIdentityService(db).decline_or_cancel_transfer(transfer_id, current_user)


@router.get(
    "/pets/{pet_id}/identity-history",
    response_model=list[PetIdentityHistoryRead],
    summary="View append-only Pet ID, QR linkage, caregiver, and ownership history",
)
def list_identity_history(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PetIdentityHistoryRead]:
    return PetIdentityService(db).list_identity_history(pet_id, current_user)
