from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AppException, NotFoundError
from app.models.health import HealthRecordSource, HealthVerificationStatus
from app.models.medical import (
    HealthcareAccessLog,
    MedicalDocument,
    MedicalDocumentCategory,
    MedicalEvent,
)
from app.models.user import User
from app.schemas.medical import (
    HealthcareAccessLogRead,
    MedicalDocumentRead,
    MedicalEventCreate,
    MedicalEventRead,
    MedicalEventUpdate,
    SignedDocumentAccessResponse,
)
from app.services.medical_storage_service import (
    ALLOWED_DOC_TYPES,
    SIGNED_URL_TTL_SECONDS,
    PrivateDocumentStorage,
    build_private_document_key,
    get_private_document_storage,
    validate_medical_document_bytes,
)
from app.services.pet_identity_service import authorize_pet_access

_VALID_DOC_CATEGORIES = {c.value for c in MedicalDocumentCategory}


class MedicalService:
    def __init__(self, db: Session, storage: PrivateDocumentStorage | None = None) -> None:
        self.db = db
        self._storage = storage

    @property
    def storage(self) -> PrivateDocumentStorage:
        if self._storage is None:
            self._storage = get_private_document_storage()
        return self._storage

    def _audit(
        self,
        *,
        pet_id: UUID,
        actor_user_id: UUID | None,
        action: str,
        entity_type: str,
        entity_id: str | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        # Never store raw file contents, storage keys, or private medical notes in audit logs.
        self.db.add(
            HealthcareAccessLog(
                pet_id=pet_id,
                actor_user_id=actor_user_id,
                action=action,
                entity_type=entity_type,
                entity_id=entity_id,
                details=details or {},
            )
        )
        self.db.flush()

    # --- Documents ---
    def upload_document(
        self,
        pet_id: UUID,
        actor: User,
        *,
        raw_bytes: bytes,
        original_filename: str | None,
        declared_content_type: str | None,
        category: str,
        title: str,
        notes: str | None = None,
        event_date: date | None = None,
        related_event_id: UUID | None = None,
    ) -> MedicalDocumentRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        cat = category.upper().strip()
        if cat not in _VALID_DOC_CATEGORIES:
            raise AppException(
                "Invalid medical document category.",
                code="INVALID_DOC_CATEGORY",
                status_code=400,
            )
        clean_title = title.strip()
        if len(clean_title) < 2:
            raise AppException("Document title is required.", code="INVALID_TITLE", status_code=400)

        mime_type, safe_name, checksum = validate_medical_document_bytes(
            raw_bytes,
            declared_content_type=declared_content_type,
            original_filename=original_filename,
        )
        ext, _ = ALLOWED_DOC_TYPES[mime_type]
        key = build_private_document_key(pet.id, ext)

        # Upload to private storage first so failed uploads never create orphan DB rows.
        self.storage.upload(key=key, data=raw_bytes, content_type=mime_type)

        doc = MedicalDocument(
            pet_id=pet.id,
            uploaded_by_user_id=actor.id,
            category=cat,
            title=clean_title[:160],
            notes=(notes or "").strip() or None,
            event_date=event_date,
            storage_key=key,
            original_filename=safe_name,
            mime_type=mime_type,
            file_size_bytes=len(raw_bytes),
            sha256_checksum=checksum,
            related_event_id=related_event_id,
            # Uploaded documents are never auto-marked VET_VERIFIED.
            record_source=HealthRecordSource.OWNER_REPORTED.value,
            verification_status=HealthVerificationStatus.UNVERIFIED.value,
        )
        self.db.add(doc)
        self.db.flush()
        self._audit(
            pet_id=pet.id,
            actor_user_id=actor.id,
            action="DOC_UPLOADED",
            entity_type="medical_document",
            entity_id=str(doc.id),
            details={"category": cat, "mime_type": mime_type, "size_bytes": len(raw_bytes)},
        )
        self.db.commit()
        self.db.refresh(doc)
        return MedicalDocumentRead.model_validate(doc)

    def list_documents(
        self, pet_id: UUID, actor: User, *, category: str | None = None
    ) -> list[MedicalDocumentRead]:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
        stmt = select(MedicalDocument).where(
            MedicalDocument.pet_id == pet.id,
            MedicalDocument.is_archived.is_(False),
        )
        if category:
            stmt = stmt.where(MedicalDocument.category == category.upper().strip())
        if pet.health_history_restricted_before is not None:
            stmt = stmt.where(MedicalDocument.created_at >= pet.health_history_restricted_before)
        rows = list(self.db.scalars(stmt.order_by(MedicalDocument.created_at.desc())).all())
        return [MedicalDocumentRead.model_validate(d) for d in rows]

    def _get_authorized_document(self, pet_id: UUID, doc_id: UUID, actor: User) -> MedicalDocument:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
        doc = self.db.scalar(
            select(MedicalDocument).where(
                MedicalDocument.id == doc_id,
                MedicalDocument.pet_id == pet.id,
                MedicalDocument.is_archived.is_(False),
            )
        )
        if doc is None:
            raise NotFoundError("Medical document not found.", code="DOCUMENT_NOT_FOUND")
        if (
            pet.health_history_restricted_before is not None
            and doc.created_at < pet.health_history_restricted_before
        ):
            raise NotFoundError("Medical document not found.", code="DOCUMENT_NOT_FOUND")
        return doc

    def get_document_access_url(
        self, pet_id: UUID, doc_id: UUID, actor: User
    ) -> SignedDocumentAccessResponse:
        doc = self._get_authorized_document(pet_id, doc_id, actor)
        signed = self.storage.create_signed_url(
            key=doc.storage_key, expires_in=SIGNED_URL_TTL_SECONDS
        )
        uses_proxy = not bool(signed)
        access_url = (
            signed if signed else f"/api/v1/pets/{pet_id}/medical-documents/{doc.id}/download"
        )
        self._audit(
            pet_id=doc.pet_id,
            actor_user_id=actor.id,
            action="DOC_SIGNED_URL_ISSUED",
            entity_type="medical_document",
            entity_id=str(doc.id),
            details={"expires_in_seconds": SIGNED_URL_TTL_SECONDS, "proxy": uses_proxy},
        )
        self.db.commit()
        return SignedDocumentAccessResponse(
            document_id=doc.id,
            original_filename=doc.original_filename,
            mime_type=doc.mime_type,
            expires_in_seconds=SIGNED_URL_TTL_SECONDS,
            access_url=access_url,
            uses_authenticated_proxy=uses_proxy,
        )

    def download_document_bytes(
        self, pet_id: UUID, doc_id: UUID, actor: User
    ) -> tuple[bytes, str, str]:
        doc = self._get_authorized_document(pet_id, doc_id, actor)
        data = self.storage.download(key=doc.storage_key)
        self._audit(
            pet_id=doc.pet_id,
            actor_user_id=actor.id,
            action="DOC_DOWNLOADED",
            entity_type="medical_document",
            entity_id=str(doc.id),
            details={"mime_type": doc.mime_type},
        )
        self.db.commit()
        return data, doc.mime_type, doc.original_filename

    def archive_document(self, pet_id: UUID, doc_id: UUID, actor: User) -> None:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        doc = self.db.scalar(
            select(MedicalDocument).where(
                MedicalDocument.id == doc_id,
                MedicalDocument.pet_id == pet.id,
            )
        )
        if doc is None:
            raise NotFoundError("Medical document not found.", code="DOCUMENT_NOT_FOUND")
        doc.is_archived = True
        doc.archived_at = datetime.now(UTC)
        self._audit(
            pet_id=pet.id,
            actor_user_id=actor.id,
            action="DOC_ARCHIVED",
            entity_type="medical_document",
            entity_id=str(doc.id),
            details={"category": doc.category},
        )
        self.db.commit()

    # --- Medical Events ---
    def list_events(
        self, pet_id: UUID, actor: User, *, category: str | None = None
    ) -> list[MedicalEventRead]:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
        stmt = select(MedicalEvent).where(
            MedicalEvent.pet_id == pet.id,
            MedicalEvent.is_archived.is_(False),
        )
        if category:
            stmt = stmt.where(MedicalEvent.event_category == category.upper().strip())
        if pet.health_history_restricted_before is not None:
            stmt = stmt.where(
                MedicalEvent.event_date >= pet.health_history_restricted_before.date()
            )
        rows = list(
            self.db.scalars(
                stmt.order_by(MedicalEvent.event_date.desc(), MedicalEvent.created_at.desc())
            ).all()
        )
        return [MedicalEventRead.model_validate(e) for e in rows]

    def create_event(
        self, pet_id: UUID, actor: User, payload: MedicalEventCreate
    ) -> MedicalEventRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        ev = MedicalEvent(
            pet_id=pet.id,
            entered_by_user_id=actor.id,
            event_category=payload.event_category,
            title=payload.title,
            summary=(payload.summary or "").strip() or None,
            event_date=payload.event_date,
            severity_or_status=(payload.severity_or_status or "").strip() or None,
            veterinarian_name=(payload.veterinarian_name or "").strip() or None,
            clinic_name=(payload.clinic_name or "").strip() or None,
            medication_name=(payload.medication_name or "").strip() or None,
            dosage_notes=(payload.dosage_notes or "").strip() or None,
            document_id=payload.document_id,
            record_source=HealthRecordSource.OWNER_REPORTED.value,
            verification_status=HealthVerificationStatus.UNVERIFIED.value,
        )
        self.db.add(ev)
        self.db.flush()
        self._audit(
            pet_id=pet.id,
            actor_user_id=actor.id,
            action="EVENT_CREATED",
            entity_type="medical_event",
            entity_id=str(ev.id),
            details={"category": ev.event_category},
        )
        self.db.commit()
        self.db.refresh(ev)
        return MedicalEventRead.model_validate(ev)

    def update_event(
        self, pet_id: UUID, event_id: UUID, actor: User, payload: MedicalEventUpdate
    ) -> MedicalEventRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        ev = self.db.scalar(
            select(MedicalEvent).where(
                MedicalEvent.id == event_id,
                MedicalEvent.pet_id == pet.id,
                MedicalEvent.is_archived.is_(False),
            )
        )
        if ev is None:
            raise NotFoundError("Medical record not found.", code="EVENT_NOT_FOUND")
        updates = payload.model_dump(exclude_unset=True)
        for k, v in updates.items():
            setattr(ev, k, v)
        self._audit(
            pet_id=pet.id,
            actor_user_id=actor.id,
            action="EVENT_UPDATED",
            entity_type="medical_event",
            entity_id=str(ev.id),
            details={"updated_fields": sorted(updates.keys())},
        )
        self.db.commit()
        self.db.refresh(ev)
        return MedicalEventRead.model_validate(ev)

    def archive_event(self, pet_id: UUID, event_id: UUID, actor: User) -> None:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        ev = self.db.scalar(
            select(MedicalEvent).where(
                MedicalEvent.id == event_id,
                MedicalEvent.pet_id == pet.id,
            )
        )
        if ev is None:
            raise NotFoundError("Medical record not found.", code="EVENT_NOT_FOUND")
        ev.is_archived = True
        self._audit(
            pet_id=pet.id,
            actor_user_id=actor.id,
            action="EVENT_ARCHIVED",
            entity_type="medical_event",
            entity_id=str(ev.id),
            details={"category": ev.event_category},
        )
        self.db.commit()

    def list_access_logs(self, pet_id: UUID, actor: User) -> list[HealthcareAccessLogRead]:
        authorize_pet_access(self.db, pet_id, actor, owner_only=True)
        rows = list(
            self.db.scalars(
                select(HealthcareAccessLog)
                .where(HealthcareAccessLog.pet_id == pet_id)
                .order_by(HealthcareAccessLog.created_at.desc())
                .limit(100)
            ).all()
        )
        return [HealthcareAccessLogRead.model_validate(r) for r in rows]
