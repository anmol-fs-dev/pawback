import type { PetGender, PetSpecies } from '@/types/pet'
import type { QRTagStatus } from '@/types/qr'

export type QRInventoryStatus = 'AVAILABLE' | 'ALLOCATED' | 'SOLD' | 'RETURNED' | 'BLOCKED'
export type QRSalesChannel = 'ONLINE' | 'ONLINE_LATER' | 'GIFT' | 'RETAIL' | 'PARTNER'

export interface ClaimVerifyResponse {
  claim_session_token: string
  expires_in_seconds: number
  serial_number: string
  public_token: string
  masked_token: string
  sales_channel: QRSalesChannel
  design_name: string | null
  product_name: string | null
}

export interface ActivationPetInput {
  name: string
  species: PetSpecies
  breed?: string
  gender?: PetGender
  approximate_age?: string
  colour?: string
  identifying_marks?: string
  public_medical_notes?: string
  public_handling_instructions?: string
  missing_pet_instructions?: string
  public_show_phone: boolean
  public_show_whatsapp: boolean
  public_show_medical: boolean
  public_show_breed: boolean
  public_show_gender: boolean
  emergency_contact_name?: string
  emergency_contact_phone?: string
}

export interface ActivateTagResponse {
  tag_id: string
  serial_number: string
  public_token: string
  public_url: string
  pet_id: string
  pet_name: string
  status: QRTagStatus
  claimed_at: string
}

export interface OwnerTagSummary {
  id: string
  serial_number: string
  public_token: string
  masked_token: string
  public_url: string
  label: string | null
  status: QRTagStatus
  inventory_status: QRInventoryStatus
  sales_channel: QRSalesChannel
  pet_id: string | null
  pet_name: string | null
  batch_code: string | null
  design_name: string | null
  product_name: string | null
  claimed_at: string | null
  activated_at: string | null
  created_at: string
  needs_activation: boolean
}

export interface RetailBatchRead {
  id: string
  batch_code: string
  batch_name: string
  product_id: string
  product_name: string
  design_id: string | null
  design_name: string | null
  quantity: number
  allocated_partner: string | null
  allocation_date: string | null
  batch_status: 'GENERATED' | 'ALLOCATED' | 'PARTIAL' | 'CLOSED'
  internal_notes: string | null
  exported_at: string | null
  created_at: string
  unclaimed_count: number
  active_count: number
  allocated_count: number
  sold_count: number
  blocked_count: number
}

export interface PaginatedResult<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export interface AdminQRInventoryItem {
  id: string
  serial_number: string
  public_token_masked: string
  public_url: string
  status: QRTagStatus
  inventory_status: QRInventoryStatus
  sales_channel: QRSalesChannel
  pet_id: string | null
  pet_name: string | null
  owner_email: string | null
  design_name: string | null
  batch_code: string | null
  allocated_partner: string | null
  claimed_at: string | null
  failed_claim_attempts: number
  is_locked: boolean
  created_at: string
}
