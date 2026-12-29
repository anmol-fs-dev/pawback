export type VaccineCategory = 'CORE' | 'NON_CORE' | 'BOOSTER' | 'OTHER'
export type ReminderType =
  | 'VACCINATION'
  | 'DEWORMING'
  | 'MEDICATION'
  | 'APPOINTMENT'
  | 'FOLLOW_UP'
  | 'GENERAL'
export type ReminderStatus = 'UPCOMING' | 'COMPLETED' | 'RESCHEDULED' | 'DISMISSED'

export interface PetCaregiver {
  id: string
  pet_id: string
  user_id: string
  user_name: string
  user_email: string
  relationship_label: string
  status: 'ACTIVE' | 'REVOKED'
  can_view_profile: boolean
  can_edit_profile: boolean
  can_view_health: boolean
  can_edit_health: boolean
  can_receive_reminders: boolean
  revoked_at: string | null
  created_at: string
}

export interface OwnershipTransfer {
  id: string
  pet_id: string
  pet_code: string
  pet_name: string
  from_owner_id: string
  from_owner_name: string
  from_owner_email: string
  to_user_id: string | null
  to_email: string
  include_health_history: boolean
  revoke_existing_caregivers: boolean
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED'
  transfer_note: string | null
  responded_at: string | null
  created_at: string
}

export interface PetIdentityHistoryItem {
  id: string
  pet_id: string
  pet_code_snapshot: string
  event_type: string
  actor_user_id: string | null
  actor_name: string | null
  subject_user_id: string | null
  subject_name: string | null
  details: Record<string, unknown>
  created_at: string
}

export interface VaccinationRecord {
  id: string
  pet_id: string
  vaccine_name: string
  vaccine_category: VaccineCategory
  administered_date: string
  next_due_date: string | null
  veterinarian_name: string | null
  clinic_name: string | null
  batch_lot_number: string | null
  notes: string | null
  record_source: string
  verification_status: string
  document_id: string | null
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface DewormingRecord {
  id: string
  pet_id: string
  product_name: string
  administered_date: string
  dosage_info: string | null
  next_due_date: string | null
  veterinarian_name: string | null
  clinic_name: string | null
  notes: string | null
  record_source: string
  verification_status: string
  document_id: string | null
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface HealthReminder {
  id: string
  pet_id: string
  pet_name: string
  pet_code: string
  reminder_type: ReminderType
  source_entity_type: string | null
  source_entity_id: string | null
  title: string
  description: string | null
  due_date: string
  status: ReminderStatus
  is_overdue: boolean
  completed_at: string | null
  email_notified_at: string | null
  created_at: string
}

export type MedicalDocumentCategory =
  | 'VACCINATION_CERT'
  | 'DEWORMING_RECORD'
  | 'PRESCRIPTION'
  | 'DIAGNOSTIC_REPORT'
  | 'BLOOD_TEST'
  | 'IMAGING'
  | 'SURGERY_RECORD'
  | 'CONSULTATION_NOTE'
  | 'OTHER'

export type MedicalEventCategory =
  | 'MEDICAL_HISTORY'
  | 'ALLERGY'
  | 'CONDITION'
  | 'SURGERY'
  | 'PRESCRIPTION'
  | 'DIAGNOSTIC_REPORT'
  | 'BLOOD_TEST'
  | 'IMAGING'
  | 'CONSULTATION_NOTE'
  | 'MEDICATION'

export interface MedicalDocument {
  id: string
  pet_id: string
  category: MedicalDocumentCategory
  title: string
  notes: string | null
  event_date: string | null
  original_filename: string
  mime_type: string
  file_size_bytes: number
  sha256_checksum: string
  related_event_id: string | null
  record_source: string
  verification_status: string
  is_archived: boolean
  created_at: string
}

export interface SignedDocumentAccessResponse {
  document_id: string
  original_filename: string
  mime_type: string
  expires_in_seconds: number
  access_url: string
  uses_authenticated_proxy: boolean
}

export interface MedicalEvent {
  id: string
  pet_id: string
  event_category: MedicalEventCategory
  title: string
  summary: string | null
  event_date: string
  severity_or_status: string | null
  veterinarian_name: string | null
  clinic_name: string | null
  medication_name: string | null
  dosage_notes: string | null
  document_id: string | null
  record_source: string
  verification_status: string
  is_archived: boolean
  created_at: string
  updated_at: string
}

export interface HealthTimelineEvent {
  id: string
  pet_id: string
  category: 'VACCINATION' | 'DEWORMING' | 'REMINDER' | 'MEDICAL_EVENT' | 'DOCUMENT'
  title: string
  subtitle: string
  event_date: string
  record_source: string
  verification_status: string
  is_overdue: boolean
}

export interface PetHealthOverview {
  pet_id: string
  pet_code: string
  pet_name: string
  health_history_restricted_before: string | null
  upcoming_vaccinations: VaccinationRecord[]
  upcoming_deworming: DewormingRecord[]
  upcoming_reminders: HealthReminder[]
  overdue_reminders: HealthReminder[]
  recent_timeline: HealthTimelineEvent[]
  medical_disclaimer: string
}
