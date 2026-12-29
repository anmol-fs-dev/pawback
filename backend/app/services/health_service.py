from datetime import UTC, date, datetime
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.models.health import (
    DewormingRecord,
    HealthRecordSource,
    HealthReminder,
    HealthVerificationStatus,
    ReminderStatus,
    ReminderType,
    VaccinationRecord,
)
from app.models.medical import MedicalDocument, MedicalEvent
from app.models.pet import Pet
from app.models.user import User
from app.schemas.health import (
    DewormingCreate,
    DewormingRead,
    DewormingUpdate,
    HealthReminderCreate,
    HealthReminderRead,
    HealthReminderUpdate,
    HealthTimelineEvent,
    PetHealthOverview,
    VaccinationCreate,
    VaccinationRead,
    VaccinationUpdate,
)
from app.services.pet_identity_service import authorize_pet_access


def _reminder_to_read(r: HealthReminder, pet: Pet | None = None) -> HealthReminderRead:
    today = date.today()
    is_overdue = r.status == ReminderStatus.UPCOMING.value and r.due_date < today
    return HealthReminderRead(
        id=r.id,
        pet_id=r.pet_id,
        pet_name=pet.name if pet else (r.pet.name if r.pet else ""),
        pet_code=pet.pet_code if pet else (r.pet.pet_code if r.pet else ""),
        reminder_type=r.reminder_type,
        source_entity_type=r.source_entity_type,
        source_entity_id=r.source_entity_id,
        title=r.title,
        description=r.description,
        due_date=r.due_date,
        status=r.status,
        is_overdue=is_overdue,
        completed_at=r.completed_at,
        email_notified_at=r.email_notified_at,
        created_at=r.created_at,
    )


class HealthService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _sync_linked_reminder(
        self,
        *,
        pet: Pet,
        owner_id: UUID,
        reminder_type: ReminderType,
        source_entity_type: str,
        source_entity_id: UUID,
        title: str,
        due_date: date | None,
    ) -> None:
        existing = self.db.scalar(
            select(HealthReminder).where(
                HealthReminder.source_entity_type == source_entity_type,
                HealthReminder.source_entity_id == source_entity_id,
            )
        )
        if due_date is None:
            if existing and existing.status == ReminderStatus.UPCOMING.value:
                existing.status = ReminderStatus.DISMISSED.value
            return

        if existing is not None:
            existing.title = title
            existing.due_date = due_date
            if existing.status in (
                ReminderStatus.DISMISSED.value,
                ReminderStatus.RESCHEDULED.value,
            ):
                existing.status = ReminderStatus.UPCOMING.value
            existing.email_notified_at = None
        else:
            idem = f"{source_entity_type}:{source_entity_id}"
            self.db.add(
                HealthReminder(
                    pet_id=pet.id,
                    user_id=owner_id,
                    reminder_type=reminder_type.value,
                    source_entity_type=source_entity_type,
                    source_entity_id=source_entity_id,
                    title=title,
                    description="Based on owner-entered or veterinarian-provided date.",
                    due_date=due_date,
                    status=ReminderStatus.UPCOMING.value,
                    idempotency_key=idem,
                )
            )

    def _apply_privacy_cutoff(self, stmt, date_col, pet: Pet, is_primary_owner: bool):
        if pet.health_history_restricted_before is not None:
            cutoff_date = pet.health_history_restricted_before.date()
            return stmt.where(date_col >= cutoff_date)
        return stmt

    # --- Vaccinations ---
    def list_vaccinations(self, pet_id: UUID, actor: User) -> list[VaccinationRead]:
        pet, access = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
        stmt = select(VaccinationRecord).where(
            VaccinationRecord.pet_id == pet.id,
            VaccinationRecord.is_archived.is_(False),
        )
        stmt = self._apply_privacy_cutoff(
            stmt, VaccinationRecord.administered_date, pet, access.is_primary_owner
        )
        rows = list(
            self.db.scalars(
                stmt.order_by(
                    VaccinationRecord.administered_date.desc(), VaccinationRecord.created_at.desc()
                )
            ).all()
        )
        return [VaccinationRead.model_validate(r) for r in rows]

    def create_vaccination(
        self, pet_id: UUID, actor: User, payload: VaccinationCreate
    ) -> VaccinationRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rec = VaccinationRecord(
            pet_id=pet.id,
            vaccine_name=payload.vaccine_name,
            vaccine_category=payload.vaccine_category,
            administered_date=payload.administered_date,
            next_due_date=payload.next_due_date,
            veterinarian_name=(payload.veterinarian_name or "").strip() or None,
            clinic_name=(payload.clinic_name or "").strip() or None,
            batch_lot_number=(payload.batch_lot_number or "").strip() or None,
            notes=(payload.notes or "").strip() or None,
            # Owner-entered records are ALWAYS marked OWNER_REPORTED & UNVERIFIED.
            record_source=HealthRecordSource.OWNER_REPORTED.value,
            verification_status=HealthVerificationStatus.UNVERIFIED.value,
            entered_by_user_id=actor.id,
        )
        self.db.add(rec)
        self.db.flush()
        self._sync_linked_reminder(
            pet=pet,
            owner_id=pet.owner_id,
            reminder_type=ReminderType.VACCINATION,
            source_entity_type="vaccination_record",
            source_entity_id=rec.id,
            title=f"{rec.vaccine_name} due for {pet.name}",
            due_date=rec.next_due_date,
        )
        self.db.commit()
        self.db.refresh(rec)
        return VaccinationRead.model_validate(rec)

    def update_vaccination(
        self, pet_id: UUID, record_id: UUID, actor: User, payload: VaccinationUpdate
    ) -> VaccinationRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rec = self.db.scalar(
            select(VaccinationRecord).where(
                VaccinationRecord.id == record_id,
                VaccinationRecord.pet_id == pet.id,
                VaccinationRecord.is_archived.is_(False),
            )
        )
        if rec is None:
            raise NotFoundError("Vaccination record not found.", code="VACCINATION_NOT_FOUND")
        updates = payload.model_dump(exclude_unset=True)
        for k, v in updates.items():
            setattr(rec, k, v)
        # Any owner edit keeps verification status unverified unless re-verified by a vet.
        if "next_due_date" in updates or "vaccine_name" in updates:
            self._sync_linked_reminder(
                pet=pet,
                owner_id=pet.owner_id,
                reminder_type=ReminderType.VACCINATION,
                source_entity_type="vaccination_record",
                source_entity_id=rec.id,
                title=f"{rec.vaccine_name} due for {pet.name}",
                due_date=rec.next_due_date,
            )
        self.db.commit()
        self.db.refresh(rec)
        return VaccinationRead.model_validate(rec)

    def archive_vaccination(self, pet_id: UUID, record_id: UUID, actor: User) -> None:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rec = self.db.scalar(
            select(VaccinationRecord).where(
                VaccinationRecord.id == record_id,
                VaccinationRecord.pet_id == pet.id,
            )
        )
        if rec is None:
            raise NotFoundError("Vaccination record not found.", code="VACCINATION_NOT_FOUND")
        rec.is_archived = True
        self._sync_linked_reminder(
            pet=pet,
            owner_id=pet.owner_id,
            reminder_type=ReminderType.VACCINATION,
            source_entity_type="vaccination_record",
            source_entity_id=rec.id,
            title=rec.vaccine_name,
            due_date=None,
        )
        self.db.commit()

    # --- Deworming ---
    def list_deworming(self, pet_id: UUID, actor: User) -> list[DewormingRead]:
        pet, access = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
        stmt = select(DewormingRecord).where(
            DewormingRecord.pet_id == pet.id,
            DewormingRecord.is_archived.is_(False),
        )
        stmt = self._apply_privacy_cutoff(
            stmt, DewormingRecord.administered_date, pet, access.is_primary_owner
        )
        rows = list(
            self.db.scalars(
                stmt.order_by(
                    DewormingRecord.administered_date.desc(), DewormingRecord.created_at.desc()
                )
            ).all()
        )
        return [DewormingRead.model_validate(r) for r in rows]

    def create_deworming(
        self, pet_id: UUID, actor: User, payload: DewormingCreate
    ) -> DewormingRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rec = DewormingRecord(
            pet_id=pet.id,
            product_name=payload.product_name,
            administered_date=payload.administered_date,
            dosage_info=(payload.dosage_info or "").strip() or None,
            next_due_date=payload.next_due_date,
            veterinarian_name=(payload.veterinarian_name or "").strip() or None,
            clinic_name=(payload.clinic_name or "").strip() or None,
            notes=(payload.notes or "").strip() or None,
            record_source=HealthRecordSource.OWNER_REPORTED.value,
            verification_status=HealthVerificationStatus.UNVERIFIED.value,
            entered_by_user_id=actor.id,
        )
        self.db.add(rec)
        self.db.flush()
        self._sync_linked_reminder(
            pet=pet,
            owner_id=pet.owner_id,
            reminder_type=ReminderType.DEWORMING,
            source_entity_type="deworming_record",
            source_entity_id=rec.id,
            title=f"{rec.product_name} deworming due for {pet.name}",
            due_date=rec.next_due_date,
        )
        self.db.commit()
        self.db.refresh(rec)
        return DewormingRead.model_validate(rec)

    def update_deworming(
        self, pet_id: UUID, record_id: UUID, actor: User, payload: DewormingUpdate
    ) -> DewormingRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rec = self.db.scalar(
            select(DewormingRecord).where(
                DewormingRecord.id == record_id,
                DewormingRecord.pet_id == pet.id,
                DewormingRecord.is_archived.is_(False),
            )
        )
        if rec is None:
            raise NotFoundError("Deworming record not found.", code="DEWORMING_NOT_FOUND")
        updates = payload.model_dump(exclude_unset=True)
        for k, v in updates.items():
            setattr(rec, k, v)
        if "next_due_date" in updates or "product_name" in updates:
            self._sync_linked_reminder(
                pet=pet,
                owner_id=pet.owner_id,
                reminder_type=ReminderType.DEWORMING,
                source_entity_type="deworming_record",
                source_entity_id=rec.id,
                title=f"{rec.product_name} deworming due for {pet.name}",
                due_date=rec.next_due_date,
            )
        self.db.commit()
        self.db.refresh(rec)
        return DewormingRead.model_validate(rec)

    def archive_deworming(self, pet_id: UUID, record_id: UUID, actor: User) -> None:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rec = self.db.scalar(
            select(DewormingRecord).where(
                DewormingRecord.id == record_id,
                DewormingRecord.pet_id == pet.id,
            )
        )
        if rec is None:
            raise NotFoundError("Deworming record not found.", code="DEWORMING_NOT_FOUND")
        rec.is_archived = True
        self._sync_linked_reminder(
            pet=pet,
            owner_id=pet.owner_id,
            reminder_type=ReminderType.DEWORMING,
            source_entity_type="deworming_record",
            source_entity_id=rec.id,
            title=rec.product_name,
            due_date=None,
        )
        self.db.commit()

    # --- Reminders ---
    def list_reminders(
        self, actor: User, *, pet_id: UUID | None = None
    ) -> list[HealthReminderRead]:
        if pet_id is not None:
            pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
            rows = list(
                self.db.scalars(
                    select(HealthReminder)
                    .where(HealthReminder.pet_id == pet.id)
                    .order_by(HealthReminder.due_date.asc())
                ).all()
            )
            return [_reminder_to_read(r, pet) for r in rows]

        rows = list(
            self.db.scalars(
                select(HealthReminder)
                .where(HealthReminder.user_id == actor.id)
                .order_by(HealthReminder.due_date.asc())
            ).all()
        )
        pet_ids = {r.pet_id for r in rows}
        pets_map: dict[UUID, Pet] = {}
        if pet_ids:
            pets = list(self.db.scalars(select(Pet).where(Pet.id.in_(pet_ids))).all())
            pets_map = {p.id: p for p in pets}
        return [_reminder_to_read(r, pets_map.get(r.pet_id)) for r in rows]

    def create_reminder(
        self, pet_id: UUID, actor: User, payload: HealthReminderCreate
    ) -> HealthReminderRead:
        pet, _ = authorize_pet_access(self.db, pet_id, actor, permission="edit_health")
        rem = HealthReminder(
            pet_id=pet.id,
            user_id=pet.owner_id,
            reminder_type=payload.reminder_type,
            title=payload.title.strip(),
            description=(payload.description or "").strip() or None,
            due_date=payload.due_date,
            status=ReminderStatus.UPCOMING.value,
            idempotency_key=f"manual:{pet.id}:{uuid4().hex}",
        )
        self.db.add(rem)
        self.db.commit()
        self.db.refresh(rem)
        return _reminder_to_read(rem, pet)

    def update_reminder(
        self, reminder_id: UUID, actor: User, payload: HealthReminderUpdate
    ) -> HealthReminderRead:
        rem = self.db.get(HealthReminder, reminder_id)
        if rem is None:
            raise NotFoundError("Reminder not found.", code="REMINDER_NOT_FOUND")
        pet, _ = authorize_pet_access(self.db, rem.pet_id, actor, permission="edit_health")
        updates = payload.model_dump(exclude_unset=True)
        for k, v in updates.items():
            setattr(rem, k, v)
        if payload.status == ReminderStatus.COMPLETED.value:
            rem.completed_at = datetime.now(UTC)
        elif payload.status == ReminderStatus.RESCHEDULED.value and payload.due_date:
            rem.status = ReminderStatus.UPCOMING.value
            rem.email_notified_at = None
        self.db.commit()
        self.db.refresh(rem)
        return _reminder_to_read(rem, pet)

    # --- Health Overview & Combined Timeline ---
    def get_pet_health_overview(self, pet_id: UUID, actor: User) -> PetHealthOverview:
        pet, access = authorize_pet_access(self.db, pet_id, actor, permission="view_health")
        vaccs = self.list_vaccinations(pet.id, actor)
        deworms = self.list_deworming(pet.id, actor)
        rems = self.list_reminders(actor, pet_id=pet.id)
        today = date.today()

        upcoming_rems = [
            r for r in rems if r.status == ReminderStatus.UPCOMING.value and r.due_date >= today
        ]
        overdue_rems = [r for r in rems if r.is_overdue]
        upcoming_vaccs = [v for v in vaccs if v.next_due_date and v.next_due_date >= today][:5]
        upcoming_deworms = [d for d in deworms if d.next_due_date and d.next_due_date >= today][:5]

        timeline: list[HealthTimelineEvent] = []
        for v in vaccs:
            timeline.append(
                HealthTimelineEvent(
                    id=f"vacc:{v.id}",
                    pet_id=pet.id,
                    category="VACCINATION",
                    title=v.vaccine_name,
                    subtitle=v.clinic_name or v.veterinarian_name or v.vaccine_category,
                    event_date=v.administered_date,
                    record_source=v.record_source,
                    verification_status=v.verification_status,
                )
            )
        for d in deworms:
            timeline.append(
                HealthTimelineEvent(
                    id=f"deworm:{d.id}",
                    pet_id=pet.id,
                    category="DEWORMING",
                    title=d.product_name,
                    subtitle=d.dosage_info or d.clinic_name or "Deworming",
                    event_date=d.administered_date,
                    record_source=d.record_source,
                    verification_status=d.verification_status,
                )
            )
        for r in rems:
            if r.status == ReminderStatus.UPCOMING.value:
                timeline.append(
                    HealthTimelineEvent(
                        id=f"rem:{r.id}",
                        pet_id=pet.id,
                        category="REMINDER",
                        title=r.title,
                        subtitle=f"Reminder ({r.reminder_type})",
                        event_date=r.due_date,
                        record_source="OWNER_REPORTED",
                        verification_status="UNVERIFIED",
                        is_overdue=r.is_overdue,
                    )
                )

        ev_stmt = select(MedicalEvent).where(
            MedicalEvent.pet_id == pet.id,
            MedicalEvent.is_archived.is_(False),
        )
        if pet.health_history_restricted_before is not None:
            ev_stmt = ev_stmt.where(
                MedicalEvent.event_date >= pet.health_history_restricted_before.date()
            )
        for ev in self.db.scalars(ev_stmt.order_by(MedicalEvent.event_date.desc())).all():
            timeline.append(
                HealthTimelineEvent(
                    id=f"med:{ev.id}",
                    pet_id=pet.id,
                    category="MEDICAL_EVENT",
                    title=ev.title,
                    subtitle=ev.clinic_name or ev.veterinarian_name or ev.event_category,
                    event_date=ev.event_date,
                    record_source=ev.record_source,
                    verification_status=ev.verification_status,
                )
            )

        doc_stmt = select(MedicalDocument).where(
            MedicalDocument.pet_id == pet.id,
            MedicalDocument.is_archived.is_(False),
        )
        if pet.health_history_restricted_before is not None:
            doc_stmt = doc_stmt.where(
                MedicalDocument.created_at >= pet.health_history_restricted_before
            )
        for doc in self.db.scalars(doc_stmt.order_by(MedicalDocument.created_at.desc())).all():
            timeline.append(
                HealthTimelineEvent(
                    id=f"doc:{doc.id}",
                    pet_id=pet.id,
                    category="DOCUMENT",
                    title=doc.title,
                    subtitle=f"{doc.category} ({doc.original_filename})",
                    event_date=doc.event_date or doc.created_at.date(),
                    record_source=doc.record_source,
                    verification_status=doc.verification_status,
                )
            )

        timeline.sort(key=lambda e: e.event_date, reverse=True)

        return PetHealthOverview(
            pet_id=pet.id,
            pet_code=pet.pet_code,
            pet_name=pet.name,
            health_history_restricted_before=pet.health_history_restricted_before
            if access.is_primary_owner or pet.health_history_restricted_before
            else None,
            upcoming_vaccinations=upcoming_vaccs,
            upcoming_deworming=upcoming_deworms,
            upcoming_reminders=upcoming_rems[:10],
            overdue_reminders=overdue_rems[:10],
            recent_timeline=timeline[:25],
        )
