import { apiClient } from '@/lib/api'
import type { Pet } from '@/types/pet'
import type {
  FoundReport,
  FoundReportCreatePayload,
  FoundReportPublicReceipt,
  FoundReportStatus,
  ScanEventType,
  ScanSummary,
} from '@/types/recovery'

const SESSION_KEY = 'pawback_anon_session'

export function getAnonymousSessionId(): string {
  try {
    let existing = sessionStorage.getItem(SESSION_KEY)
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      sessionStorage.setItem(SESSION_KEY, existing)
    }
    return existing
  } catch {
    return 'ephemeral'
  }
}

export const recoveryApi = {
  async recordScan(token: string): Promise<void> {
    try {
      await apiClient.post(`/public/pets/${token}/scan`, {
        anonymous_session_id: getAnonymousSessionId(),
      })
    } catch {
      // Analytics must never interrupt the finder viewing a pet ID page.
    }
  },

  async recordContactEvent(token: string, eventType: Exclude<ScanEventType, 'SCAN'>): Promise<void> {
    try {
      await apiClient.post(`/public/pets/${token}/contact-event`, {
        event_type: eventType,
        anonymous_session_id: getAnonymousSessionId(),
      })
    } catch {
      // Never block user from calling/messaging owner.
    }
  },

  async submitFoundReport(
    token: string,
    payload: FoundReportCreatePayload,
  ): Promise<FoundReportPublicReceipt> {
    const { data } = await apiClient.post<FoundReportPublicReceipt>(
      `/public/pets/${token}/found-reports`,
      payload,
    )
    return data
  },

  async activateLostMode(
    petId: string,
    payload: { note?: string; missing_pet_instructions?: string },
  ): Promise<Pet> {
    const { data } = await apiClient.post<Pet>(`/pets/${petId}/lost`, payload)
    return data
  },

  async markRecovered(petId: string, payload?: { note?: string }): Promise<Pet> {
    const { data } = await apiClient.post<Pet>(`/pets/${petId}/recovered`, payload ?? {})
    return data
  },

  async getScans(petId: string): Promise<ScanSummary> {
    const { data } = await apiClient.get<ScanSummary>(`/pets/${petId}/scans`)
    return data
  },

  async listReports(petId: string): Promise<FoundReport[]> {
    const { data } = await apiClient.get<FoundReport[]>(`/pets/${petId}/recovery-reports`)
    return data
  },

  async updateReportStatus(
    petId: string,
    reportId: string,
    status: FoundReportStatus,
  ): Promise<FoundReport> {
    const { data } = await apiClient.patch<FoundReport>(
      `/pets/${petId}/recovery-reports/${reportId}`,
      { status },
    )
    return data
  },
}
