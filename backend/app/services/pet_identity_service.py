import secrets
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppException, ConflictError, ForbiddenError, NotFoundError
from app.models.pet import Pet
from app.models.pet_identity import (
    CaregiverStatus,
    OwnershipTransferStatus,
    PetCaregiver,
    PetIdentityEventType,
    PetIdentityHistory,
    PetOwnershipTransfer,
)
from app.models.user import User, UserRole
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

PET_ID_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
PetPermission = Literal[
    "view_profile",
    "edit_profile",
    "view_health",
    "edit_health",
    "receive_reminders",
]


def generate_unique_pet_code(db: Session) -> str:
    """Generate a permanent, immutable, unambiguous Pawback Pet ID (PBID-XXXX-XXXX)."""
    for _ in range(20):
        p1 = "".join(secrets.choice(PET_ID_ALPHABET) for _ in range(4))
        p2 = "".join(secrets.choice(PET_ID_ALPHABET) for _ in range(4))
        candidate = f"PBID-{p1}-{p2}"
        exists = db.scalar(select(func.count(Pet.id)).where(Pet.pet_code == candidate))
        if not exists:
            return candidate
    raise AppException(
        "Unable to generate a unique permanent Pet ID.",
        code="PET_CODE_GEN_FAILED",
        status_code=500,
    )


def record_identity_event(
    db: Session,
    *,
    pet: Pet,
    event_type: PetIdentityEventType | str,
    actor_user_id: UUID | None = None,
    subject_user_id: UUID | None = None,
    details: dict[str, Any] | None = None,
) -> PetIdentityHistory:
    """Append an immutable identity/ownership audit event (never stores private medical text)."""
    ev = PetIdentityHistory(
        pet_id=pet.id,
        pet_code_snapshot=pet.pet_code,
        event_type=str(event_type),
        actor_user_id=actor_user_id,
        subject_user_id=subject_user_id,
        details=details or {},
    )
    db.add(ev)
    db.flush()
    return ev


def resolve_pet_access(
    db: Session,
    pet: Pet,
    actor: User,
) -> PetAccessSummary | None:
    """Compute effective permissions for actor on pet (owner, caregiver, or admin/support)."""
    if pet.owner_id == actor.id:
        return PetAccessSummary(
            pet_id=pet.id,
            pet_code=pet.pet_code,
            is_primary_owner=True,
            can_view_profile=True,
            can_edit_profile=True,
            can_view_health=True,
            can_edit_health=True,
            can_receive_reminders=True,
            health_history_restricted_before=pet.health_history_restricted_before,
        )

    caregiver = db.scalar(
        select(PetCaregiver).where(
            PetCaregiver.pet_id == pet.id,
            PetCaregiver.user_id == actor.id,
            PetCaregiver.status == CaregiverStatus.ACTIVE.value,
        )
    )
    if caregiver is not None:
        return PetAccessSummary(
            pet_id=pet.id,
            pet_code=pet.pet_code,
            is_primary_owner=False,
            can_view_profile=caregiver.can_view_profile,
            can_edit_profile=caregiver.can_edit_profile,
            can_view_health=caregiver.can_view_health,
            can_edit_health=caregiver.can_edit_health,
            can_receive_reminders=caregiver.can_receive_reminders,
            health_history_restricted_before=pet.health_history_restricted_before,
        )

    if actor.role == UserRole.ADMIN:
        return PetAccessSummary(
            pet_id=pet.id,
            pet_code=pet.pet_code,
            is_primary_owner=False,
            can_view_profile=True,
            can_edit_profile=True,
            can_view_health=False,
            can_edit_health=False,
            can_receive_reminders=False,
            health_history_restricted_before=pet.health_history_restricted_before,
        )
    if actor.role == UserRole.SUPPORT:
        return PetAccessSummary(
            pet_id=pet.id,
            pet_code=pet.pet_code,
            is_primary_owner=False,
            can_view_profile=True,
            can_edit_profile=False,
            can_view_health=False,
            can_edit_health=False,
            can_receive_reminders=False,
            health_history_restricted_before=pet.health_history_restricted_before,
        )
    return None


def authorize_pet_access(
    db: Session,
    pet_id: UUID,
    actor: User,
    *,
    permission: PetPermission = "view_profile",
    owner_only: bool = False,
) -> tuple[Pet, PetAccessSummary]:
    pet = db.get(Pet, pet_id)
    if pet is None:
        raise NotFoundError("Pet profile not found.", code="PET_NOT_FOUND")
    if owner_only:
        if pet.owner_id != actor.id and actor.role != UserRole.ADMIN:
            raise ForbiddenError(
                "Only the primary owner can perform this action.", code="OWNER_REQUIRED"
            )
    access = resolve_pet_access(db, pet, actor)
    if access is None:
        raise ForbiddenError("You do not have permission to access this pet.")
    allowed_map = {
        "view_profile": access.can_view_profile,
        "edit_profile": access.can_edit_profile,
        "view_health": access.can_view_health,
        "edit_health": access.can_edit_health,
        "receive_reminders": access.can_receive_reminders,
    }
    if not allowed_map.get(permission, False):
        raise ForbiddenError(
            f"You do not have '{permission}' permission for this pet.",
            code="PET_PERMISSION_DENIED",
        )
    return pet, access


class PetIdentityService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_access(self, pet_id: UUID, actor: User) -> PetAccessSummary:
        _, access = authorize_pet_access(self.db, pet_id, actor, permission="view_profile")
        return access

    def list_shared_pets(self, actor: User) -> list[SharedPetSummary]:
        rows = self.db.execute(
            select(PetCaregiver, Pet)
            .join(Pet, Pet.id == PetCaregiver.pet_id)
            .where(
                PetCaregiver.user_id == actor.id,
                PetCaregiver.status == CaregiverStatus.ACTIVE.value,
            )
            .order_by(Pet.created_at.desc())
        ).all()
        return [
            SharedPetSummary(
                id=pet.id,
                pet_code=pet.pet_code,
                name=pet.name,
                species=pet.species.value,
                breed=pet.breed,
                photo_url=pet.photo_url,
                status=pet.status.value,
                relationship_label=cg.relationship_label,
                can_view_profile=cg.can_view_profile,
                can_edit_profile=cg.can_edit_profile,
                can_view_health=cg.can_view_health,
                can_edit_health=cg.can_edit_health,
                can_receive_reminders=cg.can_receive_reminders,
            )
            for cg, pet in rows
        ]

    # --- Caregivers ---
    def _to_caregiver_read(self, cg: PetCaregiver, user: User) -> PetCaregiverRead:
        return PetCaregiverRead(
            id=cg.id,
            pet_id=cg.pet_id,
            user_id=cg.user_id,
            user_name=user.full_name,
            user_email=user.email,
            relationship_label=cg.relationship_label,
            status=cg.status,
            can_view_profile=cg.can_view_profile,
            can_edit_profile=cg.can_edit_profile,
            can_view_health=cg.can_view_health,
            can_edit_health=cg.can_edit_health,
            can_receive_reminders=cg.can_receive_reminders,
            revoked_at=cg.revoked_at,
            created_at=cg.created_at,
        )

    def list_caregivers(self, pet_id: UUID, actor: User) -> list[PetCaregiverRead]:
        authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        rows = self.db.execute(
            select(PetCaregiver, User)
            .join(User, User.id == PetCaregiver.user_id)
            .where(PetCaregiver.pet_id == pet_id)
            .order_by(PetCaregiver.status.asc(), PetCaregiver.created_at.desc())
        ).all()
        return [self._to_caregiver_read(cg, u) for cg, u in rows]

    def add_caregiver(
        self, pet_id: UUID, actor: User, payload: PetCaregiverCreate
    ) -> PetCaregiverRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        target_email = str(payload.user_email).strip().lower()
        target_user = self.db.scalar(
            select(User).where(func.lower(User.email) == target_email, User.is_active.is_(True))
        )
        if target_user is None:
            raise NotFoundError(
                "No active Pawback account found for that email address.",
                code="USER_NOT_FOUND",
            )
        if target_user.id == pet.owner_id:
            raise AppException(
                "The primary owner already has full access to this pet.",
                code="ALREADY_OWNER",
                status_code=400,
            )

        existing = self.db.scalar(
            select(PetCaregiver).where(
                PetCaregiver.pet_id == pet.id,
                PetCaregiver.user_id == target_user.id,
            )
        )
        if existing is not None:
            if existing.status == CaregiverStatus.ACTIVE.value:
                raise ConflictError(
                    "This user is already an active caregiver for this pet.",
                    code="CAREGIVER_EXISTS",
                )
            # Re-activate a previously revoked caregiver cleanly with the newly specified rights.
            existing.status = CaregiverStatus.ACTIVE.value
            existing.relationship_label = payload.relationship_label
            existing.can_view_profile = payload.can_view_profile
            existing.can_edit_profile = payload.can_edit_profile
            existing.can_view_health = payload.can_view_health
            existing.can_edit_health = payload.can_edit_health
            existing.can_receive_reminders = payload.can_receive_reminders
            existing.revoked_at = None
            existing.revoked_by_user_id = None
            existing.invited_by_user_id = actor.id
            cg = existing
        else:
            cg = PetCaregiver(
                pet_id=pet.id,
                user_id=target_user.id,
                relationship_label=payload.relationship_label,
                status=CaregiverStatus.ACTIVE.value,
                can_view_profile=payload.can_view_profile,
                can_edit_profile=payload.can_edit_profile,
                can_view_health=payload.can_view_health,
                can_edit_health=payload.can_edit_health,
                can_receive_reminders=payload.can_receive_reminders,
                invited_by_user_id=actor.id,
            )
            self.db.add(cg)
            self.db.flush()

        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.CAREGIVER_ADDED,
            actor_user_id=actor.id,
            subject_user_id=target_user.id,
            details={
                "relationship_label": cg.relationship_label,
                "permissions": {
                    "view_profile": cg.can_view_profile,
                    "edit_profile": cg.can_edit_profile,
                    "view_health": cg.can_view_health,
                    "edit_health": cg.can_edit_health,
                    "receive_reminders": cg.can_receive_reminders,
                },
            },
        )
        self.db.commit()
        self.db.refresh(cg)
        return self._to_caregiver_read(cg, target_user)

    def update_caregiver(
        self, pet_id: UUID, caregiver_id: UUID, actor: User, payload: PetCaregiverUpdate
    ) -> PetCaregiverRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        cg = self.db.scalar(
            select(PetCaregiver).where(
                PetCaregiver.id == caregiver_id, PetCaregiver.pet_id == pet.id
            )
        )
        if cg is None:
            raise NotFoundError("Caregiver not found.", code="CAREGIVER_NOT_FOUND")
        updates = payload.model_dump(exclude_unset=True)
        for k, v in updates.items():
            setattr(cg, k, v)
        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.CAREGIVER_UPDATED,
            actor_user_id=actor.id,
            subject_user_id=cg.user_id,
            details={"updated_fields": sorted(updates.keys())},
        )
        self.db.commit()
        self.db.refresh(cg)
        target_user = self.db.get(User, cg.user_id)
        assert target_user is not None
        return self._to_caregiver_read(cg, target_user)

    def revoke_caregiver(self, pet_id: UUID, caregiver_id: UUID, actor: User) -> PetCaregiverRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        cg = self.db.scalar(
            select(PetCaregiver).where(
                PetCaregiver.id == caregiver_id, PetCaregiver.pet_id == pet.id
            )
        )
        if cg is None:
            raise NotFoundError("Caregiver not found.", code="CAREGIVER_NOT_FOUND")
        cg.status = CaregiverStatus.REVOKED.value
        cg.revoked_at = datetime.now(UTC)
        cg.revoked_by_user_id = actor.id
        cg.can_view_profile = False
        cg.can_edit_profile = False
        cg.can_view_health = False
        cg.can_edit_health = False
        cg.can_receive_reminders = False
        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.CAREGIVER_REVOKED,
            actor_user_id=actor.id,
            subject_user_id=cg.user_id,
            details={"relationship_label": cg.relationship_label},
        )
        self.db.commit()
        self.db.refresh(cg)
        target_user = self.db.get(User, cg.user_id)
        assert target_user is not None
        return self._to_caregiver_read(cg, target_user)

    # --- Ownership Transfers ---
    def _to_transfer_read(self, t: PetOwnershipTransfer) -> OwnershipTransferRead:
        return OwnershipTransferRead(
            id=t.id,
            pet_id=t.pet_id,
            pet_code=t.pet.pet_code,
            pet_name=t.pet.name,
            from_owner_id=t.from_owner_id,
            from_owner_name=t.from_owner.full_name,
            from_owner_email=t.from_owner.email,
            to_user_id=t.to_user_id,
            to_email=t.to_email,
            include_health_history=t.include_health_history,
            revoke_existing_caregivers=t.revoke_existing_caregivers,
            status=t.status,
            transfer_note=t.transfer_note,
            responded_at=t.responded_at,
            created_at=t.created_at,
        )

    def initiate_transfer(
        self, pet_id: UUID, actor: User, payload: OwnershipTransferCreate
    ) -> OwnershipTransferRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        if pet.owner_id != actor.id:
            raise ForbiddenError("Only the current primary owner can transfer ownership.")
        to_email = str(payload.to_email).strip().lower()
        if to_email == actor.email.lower():
            raise AppException(
                "You cannot transfer ownership to yourself.",
                code="SELF_TRANSFER",
                status_code=400,
            )

        existing_pending = self.db.scalar(
            select(PetOwnershipTransfer).where(
                PetOwnershipTransfer.pet_id == pet.id,
                PetOwnershipTransfer.status == OwnershipTransferStatus.PENDING.value,
            )
        )
        if existing_pending is not None:
            raise ConflictError(
                "A pending ownership transfer already exists for this pet. "
                "Cancel it before starting a new one.",
                code="TRANSFER_ALREADY_PENDING",
            )

        recipient = self.db.scalar(select(User).where(func.lower(User.email) == to_email))
        transfer = PetOwnershipTransfer(
            pet_id=pet.id,
            from_owner_id=actor.id,
            to_user_id=recipient.id if recipient else None,
            to_email=to_email,
            include_health_history=payload.include_health_history,
            revoke_existing_caregivers=payload.revoke_existing_caregivers,
            status=OwnershipTransferStatus.PENDING.value,
            transfer_note=(payload.transfer_note or "").strip() or None,
        )
        self.db.add(transfer)
        self.db.flush()
        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.OWNERSHIP_TRANSFER_INITIATED,
            actor_user_id=actor.id,
            subject_user_id=recipient.id if recipient else None,
            details={
                "to_email": to_email,
                "include_health_history": payload.include_health_history,
                "revoke_existing_caregivers": payload.revoke_existing_caregivers,
            },
        )
        self.db.commit()
        loaded = self.db.scalar(
            select(PetOwnershipTransfer)
            .where(PetOwnershipTransfer.id == transfer.id)
            .options(
                selectinload(PetOwnershipTransfer.pet),
                selectinload(PetOwnershipTransfer.from_owner),
            )
        )
        assert loaded is not None
        return self._to_transfer_read(loaded)

    def list_transfers_for_user(self, actor: User) -> list[OwnershipTransferRead]:
        rows = list(
            self.db.scalars(
                select(PetOwnershipTransfer)
                .where(
                    or_(
                        PetOwnershipTransfer.from_owner_id == actor.id,
                        PetOwnershipTransfer.to_user_id == actor.id,
                        func.lower(PetOwnershipTransfer.to_email) == actor.email.lower(),
                    )
                )
                .options(
                    selectinload(PetOwnershipTransfer.pet),
                    selectinload(PetOwnershipTransfer.from_owner),
                )
                .order_by(PetOwnershipTransfer.created_at.desc())
            ).all()
        )
        return [self._to_transfer_read(r) for r in rows]

    def accept_transfer(self, transfer_id: UUID, actor: User) -> OwnershipTransferRead:
        transfer = self.db.scalar(
            select(PetOwnershipTransfer)
            .where(PetOwnershipTransfer.id == transfer_id)
            .options(
                selectinload(PetOwnershipTransfer.pet),
                selectinload(PetOwnershipTransfer.from_owner),
            )
            .with_for_update()
        )
        if transfer is None:
            raise NotFoundError("Ownership transfer not found.", code="TRANSFER_NOT_FOUND")
        if transfer.status != OwnershipTransferStatus.PENDING.value:
            raise AppException(
                "This transfer request is no longer pending.",
                code="TRANSFER_NOT_PENDING",
                status_code=409,
            )
        if transfer.to_email.lower() != actor.email.lower() and transfer.to_user_id != actor.id:
            raise ForbiddenError("Only the invited recipient can accept this transfer.")

        pet = self.db.scalar(select(Pet).where(Pet.id == transfer.pet_id).with_for_update())
        assert pet is not None
        now = datetime.now(UTC)
        prev_owner_id = pet.owner_id

        # Transfer ownership WITHOUT changing permanent pet_code!
        pet.owner_id = actor.id
        if not transfer.include_health_history:
            pet.health_history_restricted_before = now

        if transfer.revoke_existing_caregivers:
            active_cgs = list(
                self.db.scalars(
                    select(PetCaregiver).where(
                        PetCaregiver.pet_id == pet.id,
                        PetCaregiver.status == CaregiverStatus.ACTIVE.value,
                    )
                ).all()
            )
            for cg in active_cgs:
                cg.status = CaregiverStatus.REVOKED.value
                cg.revoked_at = now
                cg.revoked_by_user_id = actor.id
                cg.can_view_profile = False
                cg.can_edit_profile = False
                cg.can_view_health = False
                cg.can_edit_health = False
                cg.can_receive_reminders = False

        transfer.to_user_id = actor.id
        transfer.status = OwnershipTransferStatus.ACCEPTED.value
        transfer.responded_at = now

        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.OWNERSHIP_TRANSFER_ACCEPTED,
            actor_user_id=actor.id,
            subject_user_id=prev_owner_id,
            details={
                "previous_owner_id": str(prev_owner_id),
                "new_owner_id": str(actor.id),
                "include_health_history": transfer.include_health_history,
                "revoked_previous_caregivers": transfer.revoke_existing_caregivers,
            },
        )
        self.db.commit()
        self.db.refresh(transfer)
        return self._to_transfer_read(transfer)

    def decline_or_cancel_transfer(self, transfer_id: UUID, actor: User) -> OwnershipTransferRead:
        transfer = self.db.scalar(
            select(PetOwnershipTransfer)
            .where(PetOwnershipTransfer.id == transfer_id)
            .options(
                selectinload(PetOwnershipTransfer.pet),
                selectinload(PetOwnershipTransfer.from_owner),
            )
            .with_for_update()
        )
        if transfer is None:
            raise NotFoundError("Ownership transfer not found.", code="TRANSFER_NOT_FOUND")
        if transfer.status != OwnershipTransferStatus.PENDING.value:
            raise AppException(
                "This transfer request is no longer pending.",
                code="TRANSFER_NOT_PENDING",
                status_code=409,
            )

        is_sender = transfer.from_owner_id == actor.id
        is_recipient = (
            transfer.to_email.lower() == actor.email.lower() or transfer.to_user_id == actor.id
        )
        if not is_sender and not is_recipient:
            raise ForbiddenError("You are not authorized to update this transfer.")

        now = datetime.now(UTC)
        transfer.responded_at = now
        if is_sender:
            transfer.status = OwnershipTransferStatus.CANCELLED.value
            ev_type = PetIdentityEventType.OWNERSHIP_TRANSFER_CANCELLED
        else:
            transfer.status = OwnershipTransferStatus.DECLINED.value
            ev_type = PetIdentityEventType.OWNERSHIP_TRANSFER_DECLINED

        record_identity_event(
            self.db,
            pet=transfer.pet,
            event_type=ev_type,
            actor_user_id=actor.id,
            subject_user_id=transfer.to_user_id,
            details={"to_email": transfer.to_email},
        )
        self.db.commit()
        self.db.refresh(transfer)
        return self._to_transfer_read(transfer)

    # --- Identity Audit History ---
    def list_identity_history(self, pet_id: UUID, actor: User) -> list[PetIdentityHistoryRead]:
        authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        rows = list(
            self.db.scalars(
                select(PetIdentityHistory)
                .where(PetIdentityHistory.pet_id == pet_id)
                .order_by(PetIdentityHistory.created_at.desc())
                .limit(100)
            ).all()
        )
        user_ids: set[UUID] = set()
        for r in rows:
            if r.actor_user_id:
                user_ids.add(r.actor_user_id)
            if r.subject_user_id:
                user_ids.add(r.subject_user_id)
        names: dict[UUID, str] = {}
        if user_ids:
            u_rows = self.db.execute(
                select(User.id, User.full_name).where(User.id.in_(user_ids))
            ).all()
            names = {u[0]: u[1] for u in u_rows}
        return [
            PetIdentityHistoryRead(
                id=r.id,
                pet_id=r.pet_id,
                pet_code_snapshot=r.pet_code_snapshot,
                event_type=r.event_type,
                actor_user_id=r.actor_user_id,
                actor_name=names.get(r.actor_user_id) if r.actor_user_id else None,
                subject_user_id=r.subject_user_id,
                subject_name=names.get(r.subject_user_id) if r.subject_user_id else None,
                details=r.details,
                created_at=r.created_at,
            )
            for r in rows
        ]
