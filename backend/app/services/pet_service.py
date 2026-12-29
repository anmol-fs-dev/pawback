from datetime import UTC, date, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.health import HealthRecordSource, HealthVerificationStatus
from app.models.medical import MedicalEvent, MedicalEventCategory
from app.models.pet import EmergencyContact, MicrochipStatus, Pet, PetSpecies, PetStatus
from app.models.pet_identity import PetIdentityEventType
from app.models.user import User, UserRole
from app.repositories.pet_repo import EmergencyContactRepository, PetRepository
from app.repositories.qr_repo import QRTagRepository
from app.repositories.recovery_repo import RecoveryRepository
from app.schemas.pet import (
    DashboardSummaryResponse,
    EmergencyContactCreate,
    EmergencyContactUpdate,
    PetCreate,
    PetSummary,
    PetUpdate,
)
from app.services.pet_identity_service import (
    authorize_pet_access,
    generate_unique_pet_code,
    record_identity_event,
)
from app.services.storage_service import (
    StorageProvider,
    build_pet_photo_key,
    get_storage_provider,
    validate_and_process_pet_image,
)


class PetService:
    def __init__(self, db: Session, storage: StorageProvider | None = None) -> None:
        self.db = db
        self.pets = PetRepository(db)
        self.contacts = EmergencyContactRepository(db)
        self.qr_tags = QRTagRepository(db)
        self.recovery = RecoveryRepository(db)
        self._storage = storage

    @property
    def storage(self) -> StorageProvider:
        if self._storage is None:
            self._storage = get_storage_provider()
        return self._storage

    def _get_authorized_pet(
        self,
        pet_id: UUID,
        actor: User,
        *,
        allow_support_read: bool = False,
        require_edit: bool = False,
    ) -> Pet:
        permission = "edit_profile" if require_edit else "view_profile"
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission=permission)
        if require_edit and actor.role == UserRole.SUPPORT:
            raise ForbiddenError("Support users have read-only access to pets.")
        loaded = self.pets.get_by_id(pet.id)
        assert loaded is not None
        return loaded

    def create_pet(self, owner: User, payload: PetCreate) -> Pet:
        pet_code = generate_unique_pet_code(self.db)
        data = payload.model_dump(exclude={"known_allergies", "medical_conditions"})
        if data.get("microchip_status") is not None:
            data["microchip_status"] = data["microchip_status"].value
        if data.get("microchip_number") and not data.get("microchip_status"):
            data["microchip_status"] = MicrochipStatus.YES.value
        if payload.known_allergies and not data.get("allergies"):
            data["allergies"] = ", ".join(payload.known_allergies)

        pet = Pet(
            pet_code=pet_code,
            owner_id=owner.id,
            status=PetStatus.ACTIVE,
            **data,
        )
        self.pets.create(pet)
        self.db.flush()

        # Persist multi-entry allergies & conditions as structured owner-reported medical events.
        today = date.today()
        for title in payload.known_allergies or []:
            self.db.add(
                MedicalEvent(
                    pet_id=pet.id,
                    entered_by_user_id=owner.id,
                    event_category=MedicalEventCategory.ALLERGY.value,
                    title=title,
                    event_date=today,
                    record_source=HealthRecordSource.OWNER_REPORTED.value,
                    verification_status=HealthVerificationStatus.UNVERIFIED.value,
                )
            )
        for title in payload.medical_conditions or []:
            self.db.add(
                MedicalEvent(
                    pet_id=pet.id,
                    entered_by_user_id=owner.id,
                    event_category=MedicalEventCategory.CONDITION.value,
                    title=title,
                    event_date=today,
                    record_source=HealthRecordSource.OWNER_REPORTED.value,
                    verification_status=HealthVerificationStatus.UNVERIFIED.value,
                )
            )

        record_identity_event(
            self.db,
            pet=pet,
            event_type=PetIdentityEventType.PET_CREATED,
            actor_user_id=owner.id,
            details={"pet_name": pet.name, "species": pet.species.value},
        )
        self.db.commit()
        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def list_pets(
        self,
        owner: User,
        *,
        search: str | None = None,
        species: PetSpecies | None = None,
        status: PetStatus | None = None,
        include_archived: bool = False,
    ) -> list[PetSummary]:
        rows = self.pets.list_for_owner(
            owner.id,
            search=search,
            species=species,
            status=status,
            include_archived=include_archived,
        )
        qr_counts = self.qr_tags.count_active_by_pet_ids([pet.id for pet, _ in rows])
        return [
            PetSummary(
                id=pet.id,
                pet_code=pet.pet_code,
                owner_id=pet.owner_id,
                name=pet.name,
                species=pet.species,
                breed=pet.breed,
                photo_url=pet.photo_url,
                status=pet.status,
                emergency_contact_count=count,
                active_qr_count=qr_counts.get(pet.id, 0),
                created_at=pet.created_at,
                updated_at=pet.updated_at,
            )
            for pet, count in rows
        ]

    def get_pet(self, pet_id: UUID, actor: User) -> Pet:
        return self._get_authorized_pet(pet_id, actor, allow_support_read=True)

    def update_pet(self, pet_id: UUID, actor: User, payload: PetUpdate) -> Pet:
        pet = self._get_authorized_pet(pet_id, actor, require_edit=True)
        updates = payload.model_dump(exclude_unset=True)
        if "microchip_status" in updates and updates["microchip_status"] is not None:
            updates["microchip_status"] = updates["microchip_status"].value
        if updates.get("weight_value") is not None:
            if updates.get("weight_unit") is None and pet.weight_unit is None:
                updates["weight_unit"] = "KG"
            if updates.get("weight_recorded_at") is None and pet.weight_recorded_at is None:
                updates["weight_recorded_at"] = date.today()
        if "weight_value" in updates and updates["weight_value"] is None:
            updates["weight_unit"] = None
            updates["weight_recorded_at"] = None
        if (
            updates.get("microchip_number")
            and not updates.get("microchip_status")
            and not pet.microchip_status
        ):
            updates["microchip_status"] = MicrochipStatus.YES.value
        for field_name, value in updates.items():
            setattr(pet, field_name, value)
        self.db.commit()
        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def archive_pet(self, pet_id: UUID, actor: User) -> Pet:
        """Soft-archive pet profile so historical scans/orders remain intact (PRD §7.5)."""
        pet, _ = authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        if pet.status != PetStatus.ARCHIVED:
            pet.status = PetStatus.ARCHIVED
            pet.archived_at = datetime.now(UTC)
            record_identity_event(
                self.db,
                pet=pet,
                event_type=PetIdentityEventType.PET_ARCHIVED,
                actor_user_id=actor.id,
                details={"reason": "owner_or_admin_archived"},
            )
            self.db.commit()
        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def upload_pet_photo(self, pet_id: UUID, actor: User, raw_bytes: bytes) -> Pet:
        pet = self._get_authorized_pet(pet_id, actor)
        settings = get_settings()
        processed_bytes, content_type = validate_and_process_pet_image(
            raw_bytes,
            max_size_mb=settings.max_photo_size_mb,
        )

        old_key = pet.photo_storage_key
        new_key = build_pet_photo_key(pet.id)
        # Upload new image first so failure never leaves the pet without its existing photo.
        stored = self.storage.upload(key=new_key, data=processed_bytes, content_type=content_type)

        pet.photo_url = stored.url
        pet.photo_storage_key = stored.key
        self.db.commit()

        if old_key and old_key != new_key:
            self.storage.delete(key=old_key)

        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def add_contact(
        self, pet_id: UUID, actor: User, payload: EmergencyContactCreate
    ) -> EmergencyContact:
        pet = self._get_authorized_pet(pet_id, actor)
        contact = EmergencyContact(pet_id=pet.id, **payload.model_dump())
        self.contacts.create(contact)
        self.db.commit()
        self.db.refresh(contact)
        return contact

    def list_contacts(self, pet_id: UUID, actor: User) -> list[EmergencyContact]:
        pet = self._get_authorized_pet(pet_id, actor, allow_support_read=True)
        return self.contacts.list_for_pet(pet.id)

    def update_contact(
        self,
        pet_id: UUID,
        contact_id: UUID,
        actor: User,
        payload: EmergencyContactUpdate,
    ) -> EmergencyContact:
        pet = self._get_authorized_pet(pet_id, actor)
        contact = self.contacts.get_by_id(contact_id, pet.id)
        if contact is None:
            raise NotFoundError("Emergency contact not found.", code="CONTACT_NOT_FOUND")
        for field_name, value in payload.model_dump(exclude_unset=True).items():
            setattr(contact, field_name, value)
        self.db.commit()
        self.db.refresh(contact)
        return contact

    def delete_contact(self, pet_id: UUID, contact_id: UUID, actor: User) -> None:
        pet = self._get_authorized_pet(pet_id, actor)
        contact = self.contacts.get_by_id(contact_id, pet.id)
        if contact is None:
            raise NotFoundError("Emergency contact not found.", code="CONTACT_NOT_FOUND")
        self.contacts.delete(contact)
        self.db.commit()

    def get_dashboard_summary(self, owner: User) -> DashboardSummaryResponse:
        counts = self.pets.count_by_status_for_owner(owner.id)
        active = counts.get(PetStatus.ACTIVE, 0)
        missing = counts.get(PetStatus.MISSING, 0)
        recovered = counts.get(PetStatus.RECOVERED, 0)
        archived = counts.get(PetStatus.ARCHIVED, 0)
        recent = self.list_pets(owner, include_archived=False)[:4]
        return DashboardSummaryResponse(
            total_pets=active + missing + recovered,
            active_pets=active,
            missing_pets=missing,
            recovered_pets=recovered,
            archived_pets=archived,
            emergency_contacts_count=self.pets.count_contacts_for_owner(owner.id),
            active_qr_tags=self.qr_tags.count_active_for_owner(owner.id),
            total_scans=self.recovery.count_scans_for_owner(owner.id),
            open_found_reports=self.recovery.count_open_reports_for_owner(owner.id),
            recent_pets=recent,
        )
