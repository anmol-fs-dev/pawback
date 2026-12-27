export type PetSpecies = 'DOG' | 'CAT' | 'OTHER'
export type PetGender = 'MALE' | 'FEMALE' | 'UNKNOWN'
export type SterilisationStatus = 'STERILISED' | 'NOT_STERILISED' | 'UNKNOWN'
export type PetStatus = 'ACTIVE' | 'MISSING' | 'RECOVERED' | 'ARCHIVED'

export interface EmergencyContact {
  id: string
  pet_id: string
  contact_name: string
  phone: string
  priority: number
  is_public: boolean
  created_at: string
  updated_at: string
}

export interface PetSummary {
  id: string
  owner_id: string
  name: string
  species: PetSpecies
  breed: string | null
  photo_url: string | null
  status: PetStatus
  emergency_contact_count: number
  active_qr_count: number
  created_at: string
  updated_at: string
}

export interface Pet {
  id: string
  owner_id: string
  name: string
  species: PetSpecies
  breed: string | null
  gender: PetGender | null
  date_of_birth: string | null
  approximate_age: string | null
  colour: string | null
  identifying_marks: string | null
  photo_url: string | null
  medical_notes: string | null
  public_medical_notes: string | null
  allergies: string | null
  medication: string | null
  behaviour_notes: string | null
  public_handling_instructions: string | null
  missing_pet_instructions: string | null
  microchip_number: string | null
  sterilisation_status: SterilisationStatus | null
  public_show_phone: boolean
  public_show_whatsapp: boolean
  public_show_gender: boolean
  public_show_breed: boolean
  public_show_medical: boolean
  status: PetStatus
  archived_at: string | null
  created_at: string
  updated_at: string
  emergency_contacts: EmergencyContact[]
}

export interface DashboardSummary {
  total_pets: number
  active_pets: number
  missing_pets: number
  recovered_pets: number
  archived_pets: number
  emergency_contacts_count: number
  active_qr_tags: number
  total_scans: number
  open_found_reports: number
  recent_pets: PetSummary[]
}

export interface PetPayload {
  name: string
  species: PetSpecies
  breed?: string | null
  gender?: PetGender | null
  date_of_birth?: string | null
  approximate_age?: string | null
  colour?: string | null
  identifying_marks?: string | null
  medical_notes?: string | null
  public_medical_notes?: string | null
  allergies?: string | null
  medication?: string | null
  behaviour_notes?: string | null
  public_handling_instructions?: string | null
  missing_pet_instructions?: string | null
  microchip_number?: string | null
  sterilisation_status?: SterilisationStatus | null
  public_show_phone: boolean
  public_show_whatsapp: boolean
  public_show_gender: boolean
  public_show_breed: boolean
  public_show_medical: boolean
}
