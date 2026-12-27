from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models.pet import EmergencyContact, Pet, PetSpecies, PetStatus


class PetRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, pet: Pet) -> Pet:
        self.db.add(pet)
        self.db.flush()
        return pet

    def get_by_id(self, pet_id: UUID, *, include_contacts: bool = True) -> Pet | None:
        stmt = select(Pet).where(Pet.id == pet_id)
        if include_contacts:
            stmt = stmt.options(selectinload(Pet.emergency_contacts))
        return self.db.scalar(stmt)

    def list_for_owner(
        self,
        owner_id: UUID,
        *,
        search: str | None = None,
        species: PetSpecies | None = None,
        status: PetStatus | None = None,
        include_archived: bool = False,
    ) -> list[tuple[Pet, int]]:
        contact_count_subq = (
            select(
                EmergencyContact.pet_id,
                func.count(EmergencyContact.id).label("contact_count"),
            )
            .group_by(EmergencyContact.pet_id)
            .subquery()
        )

        filters = [Pet.owner_id == owner_id]
        if not include_archived and status is None:
            filters.append(Pet.status != PetStatus.ARCHIVED)
        if status is not None:
            filters.append(Pet.status == status)
        if species is not None:
            filters.append(Pet.species == species)
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(or_(Pet.name.ilike(pattern), Pet.breed.ilike(pattern)))

        stmt = (
            select(Pet, func.coalesce(contact_count_subq.c.contact_count, 0))
            .outerjoin(contact_count_subq, Pet.id == contact_count_subq.c.pet_id)
            .where(*filters)
            .order_by(Pet.created_at.desc())
        )
        return [(row[0], int(row[1])) for row in self.db.execute(stmt).all()]

    def count_by_status_for_owner(self, owner_id: UUID) -> dict[PetStatus, int]:
        stmt = (
            select(Pet.status, func.count(Pet.id))
            .where(Pet.owner_id == owner_id)
            .group_by(Pet.status)
        )
        rows = self.db.execute(stmt).all()
        return {row[0]: int(row[1]) for row in rows}

    def count_contacts_for_owner(self, owner_id: UUID) -> int:
        stmt = (
            select(func.count(EmergencyContact.id))
            .join(Pet, EmergencyContact.pet_id == Pet.id)
            .where(Pet.owner_id == owner_id, Pet.status != PetStatus.ARCHIVED)
        )
        return int(self.db.scalar(stmt) or 0)


class EmergencyContactRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, contact: EmergencyContact) -> EmergencyContact:
        self.db.add(contact)
        self.db.flush()
        return contact

    def get_by_id(self, contact_id: UUID, pet_id: UUID) -> EmergencyContact | None:
        stmt = select(EmergencyContact).where(
            EmergencyContact.id == contact_id,
            EmergencyContact.pet_id == pet_id,
        )
        return self.db.scalar(stmt)

    def list_for_pet(self, pet_id: UUID) -> list[EmergencyContact]:
        stmt = (
            select(EmergencyContact)
            .where(EmergencyContact.pet_id == pet_id)
            .order_by(EmergencyContact.priority.asc(), EmergencyContact.created_at.asc())
        )
        return list(self.db.scalars(stmt).all())

    def delete(self, contact: EmergencyContact) -> None:
        self.db.delete(contact)
        self.db.flush()
