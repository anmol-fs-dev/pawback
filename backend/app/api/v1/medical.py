from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.medical import (
    HealthcareAccessLogRead,
    MedicalDocumentRead,
    MedicalEventCreate,
    MedicalEventRead,
    MedicalEventUpdate,
    SignedDocumentAccessResponse,
)
from app.services.medical_service import MedicalService
from app.services.medical_storage_service import MAX_MEDICAL_DOC_MB

router = APIRouter(tags=["Pawback Health — Digital Medical Records"])


@router.get(
    "/pets/{pet_id}/medical-documents",
    response_model=list[MedicalDocumentRead],
    summary="List private medical document metadata (never exposes storage paths)",
)
def list_medical_documents(
    pet_id: UUID,
    category: str | None = Query(default=None, max_length=32),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MedicalDocumentRead]:
    return MedicalService(db).list_documents(pet_id, current_user, category=category)


@router.post(
    "/pets/{pet_id}/medical-documents",
    response_model=MedicalDocumentRead,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a private PDF, JPG, or PNG medical document (<= 10 MB)",
)
async def upload_medical_document(
    pet_id: UUID,
    file: UploadFile = File(...),
    category: str = Form(default="OTHER"),
    title: str = Form(...),
    notes: str | None = Form(default=None),
    event_date: Annotated[date | None, Form()] = None,
    related_event_id: Annotated[UUID | None, Form()] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicalDocumentRead:
    max_bytes = MAX_MEDICAL_DOC_MB * 1024 * 1024
    raw = await file.read(max_bytes + 1)
    return MedicalService(db).upload_document(
        pet_id,
        current_user,
        raw_bytes=raw,
        original_filename=file.filename,
        declared_content_type=file.content_type,
        category=category,
        title=title,
        notes=notes,
        event_date=event_date,
        related_event_id=related_event_id,
    )


@router.get(
    "/pets/{pet_id}/medical-documents/{doc_id}/access-url",
    response_model=SignedDocumentAccessResponse,
    summary="Issue a short-lived authorized access URL for a private medical document",
)
def get_medical_document_access_url(
    pet_id: UUID,
    doc_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SignedDocumentAccessResponse:
    return MedicalService(db).get_document_access_url(pet_id, doc_id, current_user)


@router.get(
    "/pets/{pet_id}/medical-documents/{doc_id}/download",
    summary="Stream an authorized private medical document securely",
)
def download_medical_document(
    pet_id: UUID,
    doc_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    data, mime_type, filename = MedicalService(db).download_document_bytes(
        pet_id, doc_id, current_user
    )
    return Response(
        content=data,
        media_type=mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete(
    "/pets/{pet_id}/medical-documents/{doc_id}",
    response_model=MessageResponse,
    summary="Archive a private medical document (audit-preserving soft archive)",
)
def archive_medical_document(
    pet_id: UUID,
    doc_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    MedicalService(db).archive_document(pet_id, doc_id, current_user)
    return MessageResponse(message="Medical document archived.")


@router.get(
    "/pets/{pet_id}/medical-events",
    response_model=list[MedicalEventRead],
    summary="List structured medical history, allergies, conditions, surgeries, prescriptions",
)
def list_medical_events(
    pet_id: UUID,
    category: str | None = Query(default=None, max_length=32),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MedicalEventRead]:
    return MedicalService(db).list_events(pet_id, current_user, category=category)


@router.post(
    "/pets/{pet_id}/medical-events",
    response_model=MedicalEventRead,
    status_code=status.HTTP_201_CREATED,
    summary="Create a private medical event linked to the permanent Pet ID",
)
def create_medical_event(
    pet_id: UUID,
    payload: MedicalEventCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicalEventRead:
    return MedicalService(db).create_event(pet_id, current_user, payload)


@router.patch(
    "/pets/{pet_id}/medical-events/{event_id}",
    response_model=MedicalEventRead,
    summary="Update a medical event record",
)
def update_medical_event(
    pet_id: UUID,
    event_id: UUID,
    payload: MedicalEventUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MedicalEventRead:
    return MedicalService(db).update_event(pet_id, event_id, current_user, payload)


@router.delete(
    "/pets/{pet_id}/medical-events/{event_id}",
    response_model=MessageResponse,
    summary="Archive a medical event record",
)
def archive_medical_event(
    pet_id: UUID,
    event_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    MedicalService(db).archive_event(pet_id, event_id, current_user)
    return MessageResponse(message="Medical record archived.")


@router.get(
    "/pets/{pet_id}/healthcare-access-logs",
    response_model=list[HealthcareAccessLogRead],
    summary="View append-only medical document & record access logs (owner only)",
)
def list_healthcare_access_logs(
    pet_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[HealthcareAccessLogRead]:
    return MedicalService(db).list_access_logs(pet_id, current_user)
