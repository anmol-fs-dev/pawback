from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.pet import Pet
from app.models.qr import QRTag, QRTagStatus


class QRTagRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, tag: QRTag) -> QRTag:
        self.db.add(tag)
        self.db.flush()
        return tag

    def get_by_id(self, tag_id: UUID) -> QRTag | None:
        return self.db.get(QRTag, tag_id)

    def get_by_token(self, token: str, *, with_pet: bool = False) -> QRTag | None:
        stmt = select(QRTag).where(QRTag.public_token == token)
        if with_pet:
            stmt = stmt.options(selectinload(QRTag.pet).selectinload(Pet.emergency_contacts))
        return self.db.scalar(stmt)

    def list_for_pet(self, pet_id: UUID) -> list[QRTag]:
        stmt = select(QRTag).where(QRTag.pet_id == pet_id).order_by(QRTag.created_at.desc())
        return list(self.db.scalars(stmt).all())

    def token_exists(self, token: str) -> bool:
        stmt = select(func.count(QRTag.id)).where(QRTag.public_token == token)
        return int(self.db.scalar(stmt) or 0) > 0

    def count_active_for_owner(self, owner_id: UUID) -> int:
        stmt = (
            select(func.count(QRTag.id))
            .join(Pet, QRTag.pet_id == Pet.id)
            .where(Pet.owner_id == owner_id, QRTag.status == QRTagStatus.ACTIVE)
        )
        return int(self.db.scalar(stmt) or 0)

    def count_active_by_pet_ids(self, pet_ids: list[UUID]) -> dict[UUID, int]:
        if not pet_ids:
            return {}
        stmt = (
            select(QRTag.pet_id, func.count(QRTag.id))
            .where(QRTag.pet_id.in_(pet_ids), QRTag.status == QRTagStatus.ACTIVE)
            .group_by(QRTag.pet_id)
        )
        return {row[0]: int(row[1]) for row in self.db.execute(stmt).all()}
