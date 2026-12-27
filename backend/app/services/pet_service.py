from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import ForbiddenError, NotFoundError
from app.models.pet import EmergencyContact, Pet, PetSpecies, PetStatus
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
    ) -> Pet:
        pet = self.pets.get_by_id(pet_id)
        if pet is None:
            raise NotFoundError("Pet profile not found.", code="PET_NOT_FOUND")
        if pet.owner_id == actor.id or actor.role == UserRole.ADMIN:
            return pet
        if allow_support_read and actor.role == UserRole.SUPPORT:
            return pet
        raise ForbiddenError("You do not have permission to access this pet profile.")

    def create_pet(self, owner: User, payload: PetCreate) -> Pet:
        pet = Pet(owner_id=owner.id, status=PetStatus.ACTIVE, **payload.model_dump())
        self.pets.create(pet)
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
        pet = self._get_authorized_pet(pet_id, actor)
        updates = payload.model_dump(exclude_unset=True)
        for field_name, value in updates.items():
            setattr(pet, field_name, value)
        self.db.commit()
        return self.pets.get_by_id(pet.id)  # type: ignore[return-value]

    def archive_pet(self, pet_id: UUID, actor: User) -> Pet:
        """Soft-archive pet profile so historical scans/orders remain intact (PRD §7.5)."""
        pet = self._get_authorized_pet(pet_id, actor)
        if pet.status != PetStatus.ARCHIVED:
            pet.status = PetStatus.ARCHIVED
            pet.archived_at = datetime.now(UTC)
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
