import type { EmergencyContactMethod, PreferredLanguage } from '@/types/auth'
import type { DietaryRestriction, Pet, PetSpecies } from '@/types/pet'

export const SPECIES_OPTIONS: { value: PetSpecies; label: string }[] = [
  { value: 'DOG', label: 'Dog' },
  { value: 'CAT', label: 'Cat' },
  { value: 'RABBIT', label: 'Rabbit' },
  { value: 'BIRD', label: 'Bird' },
  { value: 'OTHER', label: 'Other companion animal' },
]

export const DIETARY_RESTRICTION_OPTIONS: { value: DietaryRestriction; label: string }[] = [
  { value: 'GRAIN_FREE', label: 'Grain-free' },
  { value: 'NO_CHICKEN', label: 'No chicken' },
  { value: 'NO_BEEF', label: 'No beef' },
  { value: 'NO_DAIRY', label: 'No dairy' },
  { value: 'NO_GLUTEN', label: 'Gluten-free' },
  { value: 'NO_SOY', label: 'Soy-free' },
  { value: 'LOW_FAT', label: 'Low fat' },
  { value: 'LOW_PROTEIN', label: 'Low protein' },
  { value: 'RENAL_DIET', label: 'Renal diet' },
  { value: 'DIABETIC_DIET', label: 'Diabetic diet' },
  { value: 'HYPOALLERGENIC', label: 'Hypoallergenic' },
  { value: 'VEGETARIAN', label: 'Vegetarian' },
  { value: 'OTHER', label: 'Other' },
]

export const LANGUAGE_OPTIONS: { value: PreferredLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
  { value: 'mr', label: 'Marathi (मराठी)' },
  { value: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { value: 'bn', label: 'Bengali (বাংলা)' },
  { value: 'ta', label: 'Tamil (தமிழ்)' },
  { value: 'te', label: 'Telugu (తెలుగు)' },
  { value: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { value: 'ml', label: 'Malayalam (മലയാളം)' },
  { value: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { value: 'other', label: 'Other' },
]

export const EMERGENCY_CONTACT_METHOD_OPTIONS: {
  value: EmergencyContactMethod
  label: string
}[] = [
  { value: 'PHONE_CALL', label: 'Phone call' },
  { value: 'WHATSAPP', label: 'WhatsApp message' },
  { value: 'SMS', label: 'SMS text' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'ANY', label: 'Any available method' },
]

export function formatDietaryLabel(code: string): string {
  return DIETARY_RESTRICTION_OPTIONS.find((o) => o.value === code)?.label ?? code
}

export function formatMicrochipStatus(status?: string | null): string {
  if (status === 'YES') return 'Yes'
  if (status === 'NO') return 'No'
  if (status === 'UNKNOWN') return 'Unknown'
  return 'Not specified'
}

export function formatSterilisationStatus(status?: string | null): string {
  if (status === 'STERILISED') return 'Yes (Neutered / Spayed)'
  if (status === 'NOT_STERILISED') return 'No'
  if (status === 'UNKNOWN') return 'Unknown'
  return 'Not specified'
}

export function computePetProfileCompleteness(
  pet: Partial<Pet>,
  extra?: { allergyEventCount?: number; conditionEventCount?: number },
): { filled: number; total: number; percent: number } {
  const checks = [
    Boolean(pet.name),
    Boolean(pet.species),
    Boolean(pet.photo_url),
    Boolean(pet.breed),
    Boolean(pet.date_of_birth || pet.approximate_age),
    Boolean(pet.gender),
    Boolean(pet.weight_value),
    Boolean(pet.colour),
    Boolean(pet.identifying_marks),
    Boolean(pet.sterilisation_status),
    Boolean(pet.microchip_status || pet.microchip_number),
    Boolean(pet.dietary_restrictions?.length || pet.dietary_restrictions_notes),
    Boolean(pet.allergies || (extra?.allergyEventCount ?? 0) > 0),
    Boolean(pet.medical_notes || (extra?.conditionEventCount ?? 0) > 0),
  ]
  const filled = checks.filter(Boolean).length
  const total = checks.length
  return { filled, total, percent: Math.round((filled / total) * 100) }
}

