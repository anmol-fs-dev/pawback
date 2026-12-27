import type { PetGender, PetSpecies, PetStatus } from '@/types/pet'
import type { TagShape } from '@/types/studio'

export type QRTagStatus =
  | 'UNCLAIMED'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'SUSPENDED'
  | 'REVOKED'
  | 'REPLACED'
  | 'RETIRED'

export interface QRTagDesignSummary {
  customization_id: string
  design_id: string
  design_name: string
  product_name: string
  product_material: string
  shape: TagShape
  colour: string
  colour_hex: string
  finish: string
  pet_name_display: string
  font: string
  decoration: string
  qr_placement: 'center' | 'bottom' | 'back'
  unit_price_paise: number
  artwork_url: string
  updated_at: string
}

export interface QRTag {
  id: string
  pet_id: string | null
  serial_number?: string
  public_token: string
  masked_token: string
  public_url: string
  label: string | null
  status: QRTagStatus
  inventory_status?: string
  sales_channel?: string
  claimed_at?: string | null
  created_at: string
  updated_at: string
  activated_at: string | null
  revoked_at: string | null
  replaced_by_id: string | null
  latest_design: QRTagDesignSummary | null
}

export type PublicLookupState =
  | 'OK'
  | 'UNCLAIMED_TAG'
  | 'INACTIVE_TAG'
  | 'ARCHIVED_PET'
  | 'NOT_FOUND'

export interface PublicEmergencyContact {
  contact_name: string
  phone: string
  priority: number
}

export interface PublicPetProfile {
  name: string
  species: PetSpecies
  breed: string | null
  gender: PetGender | null
  approximate_age: string | null
  colour: string | null
  identifying_marks: string | null
  photo_url: string | null
  public_medical_notes: string | null
  public_handling_instructions: string | null
  missing_pet_instructions: string | null
  status: PetStatus
  show_call_button: boolean
  show_whatsapp_button: boolean
  owner_phone: string | null
  whatsapp_url: string | null
  public_contacts: PublicEmergencyContact[]
}

export interface PublicPetLookupResponse {
  state: PublicLookupState
  message: string
  serial_number?: string | null
  pet: PublicPetProfile | null
}
