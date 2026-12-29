export type PetSpecies = 'DOG' | 'CAT' | 'RABBIT' | 'BIRD' | 'OTHER'
export type PetGender = 'MALE' | 'FEMALE' | 'UNKNOWN'
export type SterilisationStatus = 'STERILISED' | 'NOT_STERILISED' | 'UNKNOWN'
export type MicrochipStatus = 'YES' | 'NO' | 'UNKNOWN'
export type WeightUnit = 'KG' | 'LB'
export type DietaryRestriction =
  | 'GRAIN_FREE'
  | 'NO_CHICKEN'
  | 'NO_BEEF'
  | 'NO_DAIRY'
  | 'NO_GLUTEN'
  | 'NO_SOY'
  | 'LOW_FAT'
  | 'LOW_PROTEIN'
  | 'RENAL_DIET'
  | 'DIABETIC_DIET'
  | 'HYPOALLERGENIC'
  | 'VEGETARIAN'
  | 'OTHER'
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
  pet_code?: string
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
  pet_code?: string
  owner_id: string
  name: string
  species: PetSpecies
  breed: string | null
  gender: PetGender | null
  date_of_birth: string | null
  approximate_age: string | null
  weight_value?: number | string | null
  weight_unit?: WeightUnit | null
  weight_recorded_at?: string | null
  colour: string | null
  identifying_marks: string | null
  photo_url: string | null
  medical_notes: string | null
  public_medical_notes: string | null
  allergies: string | null
  medication: string | null
  dietary_restrictions?: DietaryRestriction[] | null
  dietary_restrictions_notes?: string | null
  behaviour_notes: string | null
  public_handling_instructions: string | null
  missing_pet_instructions: string | null
  microchip_status?: MicrochipStatus | null
  microchip_number: string | null
  sterilisation_status: SterilisationStatus | null
  public_show_phone: boolean
  public_show_whatsapp: boolean
  public_show_gender: boolean
  public_show_breed: boolean
  public_show_medical: boolean
  status: PetStatus
  health_history_restricted_before?: string | null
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
  weight_value?: number | null
  weight_unit?: WeightUnit | null
  weight_recorded_at?: string | null
  colour?: string | null
  identifying_marks?: string | null
  medical_notes?: string | null
  public_medical_notes?: string | null
  allergies?: string | null
  medication?: string | null
  dietary_restrictions?: DietaryRestriction[] | null
  dietary_restrictions_notes?: string | null
  known_allergies?: string[] | null
  medical_conditions?: string[] | null
  behaviour_notes?: string | null
  public_handling_instructions?: string | null
  missing_pet_instructions?: string | null
  microchip_status?: MicrochipStatus | null
  microchip_number?: string | null
  sterilisation_status?: SterilisationStatus | null
  public_show_phone: boolean
  public_show_whatsapp: boolean
  public_show_gender: boolean
  public_show_breed: boolean
  public_show_medical: boolean
}
