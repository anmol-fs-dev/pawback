import { apiClient } from '@/lib/api'
import type { MessageResponse } from '@/types/auth'
import type {
  DashboardSummary,
  EmergencyContact,
  Pet,
  PetPayload,
  PetSpecies,
  PetStatus,
  PetSummary,
} from '@/types/pet'

export const petsApi = {
  async dashboardSummary(): Promise<DashboardSummary> {
    const { data } = await apiClient.get<DashboardSummary>('/dashboard/summary')
    return data
  },

  async list(params?: {
    search?: string
    species?: PetSpecies
    status?: PetStatus
    include_archived?: boolean
  }): Promise<PetSummary[]> {
    const { data } = await apiClient.get<PetSummary[]>('/pets', { params })
    return data
  },

  async get(petId: string): Promise<Pet> {
    const { data } = await apiClient.get<Pet>(`/pets/${petId}`)
    return data
  },

  async create(payload: PetPayload): Promise<Pet> {
    const { data } = await apiClient.post<Pet>('/pets', payload)
    return data
  },

  async update(petId: string, payload: Partial<PetPayload>): Promise<Pet> {
    const { data } = await apiClient.put<Pet>(`/pets/${petId}`, payload)
    return data
  },

  async archive(petId: string): Promise<Pet> {
    const { data } = await apiClient.delete<Pet>(`/pets/${petId}`)
    return data
  },

  async uploadPhoto(petId: string, file: File): Promise<Pet> {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await apiClient.post<Pet>(`/pets/${petId}/photo`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    })
    return data
  },

  async addContact(
    petId: string,
    payload: { contact_name: string; phone: string; priority: number; is_public: boolean },
  ): Promise<EmergencyContact> {
    const { data } = await apiClient.post<EmergencyContact>(`/pets/${petId}/contacts`, payload)
    return data
  },

  async updateContact(
    petId: string,
    contactId: string,
    payload: Partial<{ contact_name: string; phone: string; priority: number; is_public: boolean }>,
  ): Promise<EmergencyContact> {
    const { data } = await apiClient.put<EmergencyContact>(
      `/pets/${petId}/contacts/${contactId}`,
      payload,
    )
    return data
  },

  async deleteContact(petId: string, contactId: string): Promise<MessageResponse> {
    const { data } = await apiClient.delete<MessageResponse>(
      `/pets/${petId}/contacts/${contactId}`,
    )
    return data
  },
}
