import { apiClient } from '@/lib/api'
import type {
  DewormingRecord,
  HealthReminder,
  MedicalDocument,
  MedicalDocumentCategory,
  MedicalEvent,
  MedicalEventCategory,
  OwnershipTransfer,
  PetCaregiver,
  PetHealthOverview,
  PetIdentityHistoryItem,
  ReminderStatus,
  SignedDocumentAccessResponse,
  VaccinationRecord,
  VaccineCategory,
} from '@/types/health'

export const healthApi = {
  // --- Identity, Caregivers & Ownership ---
  async listCaregivers(petId: string): Promise<PetCaregiver[]> {
    const { data } = await apiClient.get<PetCaregiver[]>(`/pets/${petId}/caregivers`)
    return data
  },

  async addCaregiver(
    petId: string,
    payload: {
      user_email: string
      relationship_label: string
      can_view_profile: boolean
      can_edit_profile: boolean
      can_view_health: boolean
      can_edit_health: boolean
      can_receive_reminders: boolean
    },
  ): Promise<PetCaregiver> {
    const { data } = await apiClient.post<PetCaregiver>(`/pets/${petId}/caregivers`, payload)
    return data
  },

  async updateCaregiver(
    petId: string,
    caregiverId: string,
    payload: Partial<{
      can_view_profile: boolean
      can_edit_profile: boolean
      can_view_health: boolean
      can_edit_health: boolean
      can_receive_reminders: boolean
    }>,
  ): Promise<PetCaregiver> {
    const { data } = await apiClient.patch<PetCaregiver>(
      `/pets/${petId}/caregivers/${caregiverId}`,
      payload,
    )
    return data
  },

  async revokeCaregiver(petId: string, caregiverId: string): Promise<PetCaregiver> {
    const { data } = await apiClient.delete<PetCaregiver>(
      `/pets/${petId}/caregivers/${caregiverId}`,
    )
    return data
  },

  async initiateTransfer(
    petId: string,
    payload: {
      to_email: string
      include_health_history: boolean
      revoke_existing_caregivers: boolean
      transfer_note?: string
    },
  ): Promise<OwnershipTransfer> {
    const { data } = await apiClient.post<OwnershipTransfer>(`/pets/${petId}/transfers`, payload)
    return data
  },

  async listTransfers(): Promise<OwnershipTransfer[]> {
    const { data } = await apiClient.get<OwnershipTransfer[]>('/ownership-transfers')
    return data
  },

  async acceptTransfer(transferId: string): Promise<OwnershipTransfer> {
    const { data } = await apiClient.post<OwnershipTransfer>(
      `/ownership-transfers/${transferId}/accept`,
    )
    return data
  },

  async cancelTransfer(transferId: string): Promise<OwnershipTransfer> {
    const { data } = await apiClient.post<OwnershipTransfer>(
      `/ownership-transfers/${transferId}/cancel`,
    )
    return data
  },

  async listIdentityHistory(petId: string): Promise<PetIdentityHistoryItem[]> {
    const { data } = await apiClient.get<PetIdentityHistoryItem[]>(
      `/pets/${petId}/identity-history`,
    )
    return data
  },

  // --- Vaccinations, Deworming & Reminders ---
  async getHealthOverview(petId: string): Promise<PetHealthOverview> {
    const { data } = await apiClient.get<PetHealthOverview>(`/pets/${petId}/health/overview`)
    return data
  },

  async listVaccinations(petId: string): Promise<VaccinationRecord[]> {
    const { data } = await apiClient.get<VaccinationRecord[]>(`/pets/${petId}/vaccinations`)
    return data
  },

  async createVaccination(
    petId: string,
    payload: {
      vaccine_name: string
      vaccine_category: VaccineCategory
      administered_date: string
      next_due_date?: string | null
      veterinarian_name?: string
      clinic_name?: string
      batch_lot_number?: string
      notes?: string
    },
  ): Promise<VaccinationRecord> {
    const { data } = await apiClient.post<VaccinationRecord>(
      `/pets/${petId}/vaccinations`,
      payload,
    )
    return data
  },

  async archiveVaccination(petId: string, recordId: string): Promise<void> {
    await apiClient.delete(`/pets/${petId}/vaccinations/${recordId}`)
  },

  async listDeworming(petId: string): Promise<DewormingRecord[]> {
    const { data } = await apiClient.get<DewormingRecord[]>(`/pets/${petId}/deworming`)
    return data
  },

  async createDeworming(
    petId: string,
    payload: {
      product_name: string
      administered_date: string
      dosage_info?: string
      next_due_date?: string | null
      veterinarian_name?: string
      clinic_name?: string
      notes?: string
    },
  ): Promise<DewormingRecord> {
    const { data } = await apiClient.post<DewormingRecord>(`/pets/${petId}/deworming`, payload)
    return data
  },

  async archiveDeworming(petId: string, recordId: string): Promise<void> {
    await apiClient.delete(`/pets/${petId}/deworming/${recordId}`)
  },

  async updateReminder(
    reminderId: string,
    payload: { status?: ReminderStatus; due_date?: string },
  ): Promise<HealthReminder> {
    const { data } = await apiClient.patch<HealthReminder>(
      `/health-reminders/${reminderId}`,
      payload,
    )
    return data
  },

  // --- Digital Medical Records & Private Documents ---
  async listDocuments(petId: string, category?: MedicalDocumentCategory): Promise<MedicalDocument[]> {
    const { data } = await apiClient.get<MedicalDocument[]>(`/pets/${petId}/medical-documents`, {
      params: category ? { category } : undefined,
    })
    return data
  },

  async uploadDocument(
    petId: string,
    payload: {
      file: File
      category: MedicalDocumentCategory
      title: string
      notes?: string
      event_date?: string
      related_event_id?: string
    },
  ): Promise<MedicalDocument> {
    const form = new FormData()
    form.append('file', payload.file)
    form.append('category', payload.category)
    form.append('title', payload.title)
    if (payload.notes) form.append('notes', payload.notes)
    if (payload.event_date) form.append('event_date', payload.event_date)
    if (payload.related_event_id) form.append('related_event_id', payload.related_event_id)
    const { data } = await apiClient.post<MedicalDocument>(
      `/pets/${petId}/medical-documents`,
      form,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      },
    )
    return data
  },

  async getDocumentAccessUrl(
    petId: string,
    docId: string,
  ): Promise<SignedDocumentAccessResponse> {
    const { data } = await apiClient.get<SignedDocumentAccessResponse>(
      `/pets/${petId}/medical-documents/${docId}/access-url`,
    )
    return data
  },

  async downloadDocumentBlob(petId: string, docId: string): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(
      `/pets/${petId}/medical-documents/${docId}/download`,
      { responseType: 'blob' },
    )
    return data
  },

  async archiveDocument(petId: string, docId: string): Promise<void> {
    await apiClient.delete(`/pets/${petId}/medical-documents/${docId}`)
  },

  async listEvents(petId: string, category?: MedicalEventCategory): Promise<MedicalEvent[]> {
    const { data } = await apiClient.get<MedicalEvent[]>(`/pets/${petId}/medical-events`, {
      params: category ? { category } : undefined,
    })
    return data
  },

  async createEvent(
    petId: string,
    payload: {
      event_category: MedicalEventCategory
      title: string
      summary?: string
      event_date: string
      severity_or_status?: string
      veterinarian_name?: string
      clinic_name?: string
      medication_name?: string
      dosage_notes?: string
      document_id?: string
    },
  ): Promise<MedicalEvent> {
    const { data } = await apiClient.post<MedicalEvent>(`/pets/${petId}/medical-events`, payload)
    return data
  },

  async archiveEvent(petId: string, eventId: string): Promise<void> {
    await apiClient.delete(`/pets/${petId}/medical-events/${eventId}`)
  },
}
