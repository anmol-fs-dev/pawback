import type { PetStatus } from '@/types/pet'

export type ScanEventType = 'SCAN' | 'CALL_CLICK' | 'WHATSAPP_CLICK' | 'FOUND_FORM_OPEN'
export type FoundReportStatus = 'NEW' | 'CONTACTED' | 'RESOLVED' | 'CLOSED' | 'SPAM'

export interface LostStatusHistoryItem {
  id: string
  pet_id: string
  previous_status: PetStatus
  new_status: PetStatus
  note: string | null
  created_at: string
}

export interface ScanEventItem {
  id: string
  pet_id: string
  qr_tag_id: string
  event_type: ScanEventType
  scanned_at: string
  approximate_location: string | null
}

export interface ScanSummary {
  total_scans: number
  call_clicks: number
  whatsapp_clicks: number
  found_form_opens: number
  last_scanned_at: string | null
  recent_events: ScanEventItem[]
  lost_status_history: LostStatusHistoryItem[]
}

export interface FoundReport {
  id: string
  pet_id: string
  qr_tag_id: string
  finder_name: string
  finder_phone: string
  finder_email: string | null
  message: string
  location_description: string | null
  latitude: number | string | null
  longitude: number | string | null
  location_consent: boolean
  contact_consent: boolean
  status: FoundReportStatus
  created_at: string
  updated_at: string
}

export interface FoundReportCreatePayload {
  finder_name: string
  finder_phone: string
  finder_email?: string | null
  message: string
  location_description?: string | null
  latitude?: number | null
  longitude?: number | null
  location_consent: boolean
  contact_consent: boolean
}

export interface FoundReportPublicReceipt {
  report_id: string
  status: FoundReportStatus
  message: string
}
