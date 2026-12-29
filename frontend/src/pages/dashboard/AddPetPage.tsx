import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, Plus, X } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { authApi } from '@/features/auth/authApi'
import { PhotoUploadPicker } from '@/features/pets/PhotoUploadPicker'
import { petsApi } from '@/features/pets/petsApi'
import {
  DIETARY_RESTRICTION_OPTIONS,
  EMERGENCY_CONTACT_METHOD_OPTIONS,
  LANGUAGE_OPTIONS,
  SPECIES_OPTIONS,
} from '@/features/pets/petProfileOptions'
import { ApiError, type EmergencyContactMethod, type PreferredContactMethod, type PreferredLanguage } from '@/types/auth'
import type {
  DietaryRestriction,
  MicrochipStatus,
  PetGender,
  PetPayload,
  PetSpecies,
  SterilisationStatus,
  WeightUnit,
} from '@/types/pet'

type AgeMode = 'UNKNOWN' | 'DOB' | 'ESTIMATED'

const STEPS = [
  { id: 1, title: 'Create your pet', hint: 'Name & pet type required' },
  { id: 2, title: 'Pet details', hint: 'Optional & skippable' },
  { id: 3, title: 'Parent preferences', hint: 'Uses your account' },
  { id: 4, title: 'Health info', hint: 'Private & owner-reported' },
] as const

export function AddPetPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, setUser } = useAuth()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)

  // Step 1 — Mandatory (name, species) + Recommended (photo, breed, DOB/estimated age, sex)
  const [name, setName] = useState('')
  const [species, setSpecies] = useState<PetSpecies>('DOG')
  const [breed, setBreed] = useState('')
  const [gender, setGender] = useState<PetGender | ''>('')
  const [ageMode, setAgeMode] = useState<AgeMode>('UNKNOWN')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [approximateAge, setApproximateAge] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)

  // Step 2 — Recommended pet details (weight, colour, distinguishing marks, neutered, microchip)
  const [weightValue, setWeightValue] = useState('')
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('KG')
  const [weightRecordedAt, setWeightRecordedAt] = useState('')
  const [colour, setColour] = useState('')
  const [identifyingMarks, setIdentifyingMarks] = useState('')
  const [sterilisationStatus, setSterilisationStatus] = useState<SterilisationStatus | ''>('')
  const [microchipStatus, setMicrochipStatus] = useState<MicrochipStatus | ''>('')

  // Step 3 — Pet parent preferences (reuses existing account — never duplicates)
  const [parentName, setParentName] = useState(user?.full_name ?? '')
  const [city, setCity] = useState(user?.city ?? '')
  const [stateName, setStateName] = useState(user?.state ?? '')
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(
    user?.preferred_language ?? 'en',
  )
  const [preferredContactMethod, setPreferredContactMethod] = useState<PreferredContactMethod>(
    user?.preferred_contact_method ?? 'EMAIL',
  )
  const [notifyHealthReminders, setNotifyHealthReminders] = useState(
    user?.notify_health_reminders ?? true,
  )
  const [notifyRecoveryAlerts, setNotifyRecoveryAlerts] = useState(
    user?.notify_recovery_alerts ?? true,
  )
  const [marketingOptIn, setMarketingOptIn] = useState(user?.marketing_opt_in ?? false)
  const [emergencyContactMethod, setEmergencyContactMethod] = useState<
    EmergencyContactMethod | ''
  >(user?.emergency_contact_method ?? '')

  useEffect(() => {
    if (!user) return
    setParentName((prev) => prev || user.full_name)
    setCity((prev) => prev || user.city || '')
    setStateName((prev) => prev || user.state || '')
    setPreferredLanguage(user.preferred_language ?? 'en')
    setPreferredContactMethod(user.preferred_contact_method ?? 'EMAIL')
    setNotifyHealthReminders(user.notify_health_reminders ?? true)
    setNotifyRecoveryAlerts(user.notify_recovery_alerts ?? true)
    setMarketingOptIn(user.marketing_opt_in ?? false)
    setEmergencyContactMethod(user.emergency_contact_method ?? '')
  }, [user])

  // Step 4 — Recommended health info (multi-entry allergies & conditions + dietary restrictions)
  const [allergyDraft, setAllergyDraft] = useState('')
  const [knownAllergies, setKnownAllergies] = useState<string[]>([])
  const [conditionDraft, setConditionDraft] = useState('')
  const [medicalConditions, setMedicalConditions] = useState<string[]>([])
  const [dietaryRestrictions, setDietaryRestrictions] = useState<DietaryRestriction[]>([])
  const [dietaryNotes, setDietaryNotes] = useState('')

  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Live lightweight completeness indicator (never pressures users)
  const completenessChecks = [
    Boolean(name.trim()),
    Boolean(species),
    Boolean(photoFile),
    Boolean(breed.trim()),
    ageMode === 'DOB' ? Boolean(dateOfBirth) : ageMode === 'ESTIMATED' ? Boolean(approximateAge.trim()) : false,
    Boolean(gender),
    Boolean(weightValue),
    Boolean(colour.trim()),
    Boolean(identifyingMarks.trim()),
    Boolean(sterilisationStatus),
    Boolean(microchipStatus),
    Boolean(city.trim() || stateName.trim()),
    knownAllergies.length > 0 || medicalConditions.length > 0 || dietaryRestrictions.length > 0,
  ]
  const completenessPct = Math.round(
    (completenessChecks.filter(Boolean).length / completenessChecks.length) * 100,
  )

  const addChip = (
    draft: string,
    list: string[],
    setList: (next: string[]) => void,
    setDraft: (v: string) => void,
  ) => {
    const cleaned = draft.trim()
    if (!cleaned) return
    if (!list.some((item) => item.toLowerCase() === cleaned.toLowerCase())) {
      setList([...list, cleaned])
    }
    setDraft('')
  }

  const toggleDietary = (code: DietaryRestriction) => {
    setDietaryRestrictions((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    )
  }

  const validateStepOne = (): boolean => {
    if (!name.trim()) {
      setErrorMsg('Please enter your pet’s name.')
      return false
    }
    if (!species) {
      setErrorMsg('Please select a pet type.')
      return false
    }
    return true
  }

  const goNext = () => {
    setErrorMsg(null)
    if (step === 1 && !validateStepOne()) return
    setStep((prev) => (prev < 4 ? ((prev + 1) as 1 | 2 | 3 | 4) : prev))
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setErrorMsg(null)
    if (!validateStepOne()) {
      setStep(1)
      return
    }

    const parsedWeight = weightValue.trim() ? Number(weightValue) : null
    if (parsedWeight !== null && (Number.isNaN(parsedWeight) || parsedWeight <= 0 || parsedWeight > 500)) {
      setErrorMsg('Weight must be a number between 0 and 500.')
      setStep(2)
      return
    }

    const payload: PetPayload = {
      name: name.trim(),
      species,
      breed: breed.trim() || null,
      gender: gender || null,
      date_of_birth: ageMode === 'DOB' && dateOfBirth ? dateOfBirth : null,
      approximate_age: ageMode === 'ESTIMATED' && approximateAge.trim() ? approximateAge.trim() : null,
      weight_value: parsedWeight,
      weight_unit: parsedWeight !== null ? weightUnit : null,
      weight_recorded_at: parsedWeight !== null && weightRecordedAt ? weightRecordedAt : null,
      colour: colour.trim() || null,
      identifying_marks: identifyingMarks.trim() || null,
      sterilisation_status: sterilisationStatus || null,
      microchip_status: microchipStatus || null,
      dietary_restrictions: dietaryRestrictions.length > 0 ? dietaryRestrictions : null,
      dietary_restrictions_notes: dietaryNotes.trim() || null,
      known_allergies: knownAllergies.length > 0 ? knownAllergies : null,
      medical_conditions: medicalConditions.length > 0 ? medicalConditions : null,
      // Privacy-first defaults (PRD §7.15)
      public_show_phone: false,
      public_show_whatsapp: false,
      public_show_gender: true,
      public_show_breed: true,
      public_show_medical: true,
    }

    setSubmitting(true)
    try {
      const pet = await petsApi.create(payload)
      let warning: string | undefined

      if (photoFile) {
        try {
          await petsApi.uploadPhoto(pet.id, photoFile)
        } catch (uploadErr) {
          warning =
            uploadErr instanceof ApiError
              ? `Profile created, but photo upload failed: ${uploadErr.message}`
              : 'Profile created, but photo upload failed. You can upload it anytime from the profile.'
        }
      }

      if (user) {
        try {
          const updatedUser = await authApi.updateProfile({
            full_name: parentName.trim().length >= 2 ? parentName.trim() : user.full_name,
            city: city.trim() || null,
            state: stateName.trim() || null,
            preferred_language: preferredLanguage,
            preferred_contact_method: preferredContactMethod,
            notify_health_reminders: notifyHealthReminders,
            notify_recovery_alerts: notifyRecoveryAlerts,
            marketing_opt_in: marketingOptIn,
            emergency_contact_method: emergencyContactMethod || null,
          })
          setUser(updatedUser)
        } catch {
          // Never block pet creation if optional parent preferences update fails.
        }
      }

      queryClient.invalidateQueries({ queryKey: ['pets'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      navigate(`/dashboard/pets/${pet.id}`, {
        replace: true,
        state: warning ? { warning } : undefined,
      })
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to register pet profile.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/dashboard/pets"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E45] hover:text-[#164E41]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to My Pets
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold text-[#171717] sm:text-3xl">
            Register a New Pet
          </h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Only pet name and pet type are required. You can complete these details later from your
            pet&apos;s profile.
          </p>
        </div>

        <div className="rounded-xl border border-[#171717]/20 bg-[#FFFDF7] px-3.5 py-2 text-xs">
          <div className="flex items-center justify-between gap-3 font-bold text-[#171717]">
            <span>Profile completeness</span>
            <span>{completenessPct}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-[#171717]/10">
            <div
              className="h-full rounded-full bg-[#164E41] transition-all"
              style={{ width: `${completenessPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Stepper */}
      <nav aria-label="Pet registration steps" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s) => {
          const active = step === s.id
          const done = step > s.id
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id > 1 && !validateStepOne()) return
                setErrorMsg(null)
                setStep(s.id)
              }}
              className={`rounded-xl border-2 px-3 py-2.5 text-left transition cursor-pointer ${
                active
                  ? 'border-[#171717] bg-[#164E41] text-[#F3EBD8] shadow-[2px_2px_0_0_#171717]'
                  : done
                    ? 'border-[#164E41]/40 bg-[#E6F1ED] text-[#164E41]'
                    : 'border-[#171717]/15 bg-white text-[#524E45] hover:border-[#171717]/40'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
                {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : `Step ${s.id}`}
              </div>
              <p className="mt-0.5 text-xs font-bold leading-tight">{s.title}</p>
            </button>
          )
        })}
      </nav>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {step === 1 && (
          <Card className="space-y-5 p-6">
            <div>
              <h2 className="text-lg font-bold text-[#171717]">Step 1 — Create your pet</h2>
              <p className="text-xs text-[#524E45]">
                Only pet name and pet type are required. Everything else can be skipped.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pet-name">Pet name *</Label>
                <Input
                  id="pet-name"
                  placeholder="e.g. Bruno"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-species">Pet type *</Label>
                <select
                  id="pet-species"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                  value={species}
                  onChange={(e) => setSpecies(e.target.value as PetSpecies)}
                >
                  {SPECIES_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-breed">Breed (recommended)</Label>
                <Input
                  id="pet-breed"
                  placeholder="e.g. Indie, Labrador, Mixed breed, Unknown"
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {['Unknown', 'Mixed breed', 'Indie'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBreed(preset)}
                      className="rounded-full border border-[#171717]/20 bg-[#F3EBD8] px-2.5 py-0.5 text-[11px] font-bold text-[#171717] hover:border-[#171717] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-gender">Sex (recommended)</Label>
                <select
                  id="pet-gender"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as PetGender | '')}
                >
                  <option value="">Not specified</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#171717]/15 bg-[#F3EBD8]/60 p-4">
              <Label>Date of birth or approximate age (recommended)</Label>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'UNKNOWN', label: 'Unknown' },
                    { id: 'DOB', label: 'Confirmed date of birth' },
                    { id: 'ESTIMATED', label: 'Estimated / approximate age' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAgeMode(opt.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${
                      ageMode === opt.id
                        ? 'border-[#171717] bg-[#164E41] text-[#F3EBD8]'
                        : 'border-[#171717]/25 bg-white text-[#171717]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {ageMode === 'DOB' && (
                <div className="pt-2 max-w-xs">
                  <Label htmlFor="pet-dob" className="sr-only">
                    Date of birth
                  </Label>
                  <Input
                    id="pet-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>
              )}
              {ageMode === 'ESTIMATED' && (
                <div className="pt-2 max-w-xs">
                  <Label htmlFor="pet-age" className="sr-only">
                    Approximate age
                  </Label>
                  <Input
                    id="pet-age"
                    placeholder="e.g. ~2 years, 6 months"
                    value={approximateAge}
                    onChange={(e) => setApproximateAge(e.target.value)}
                  />
                  <p className="mt-1 text-[11px] text-[#524E45]">
                    Stored separately as an estimate — never converted into a fake birth date.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label>Pet photograph (recommended — optional)</Label>
              <PhotoUploadPicker
                selectedFile={photoFile}
                onFileChange={setPhotoFile}
                disabled={submitting}
              />
            </div>
          </Card>
        )}

        {step === 2 && (
          <Card className="space-y-5 p-6">
            <div>
              <h2 className="text-lg font-bold text-[#171717]">Step 2 — Complete pet details</h2>
              <p className="text-xs text-[#524E45]">
                All fields below are optional. You can complete these details later from your
                pet&apos;s profile.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pet-weight">Weight</Label>
                <Input
                  id="pet-weight"
                  type="number"
                  min="0.1"
                  max="500"
                  step="0.1"
                  placeholder="e.g. 12.5"
                  value={weightValue}
                  onChange={(e) => setWeightValue(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-weight-unit">Unit</Label>
                <select
                  id="pet-weight-unit"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                  value={weightUnit}
                  onChange={(e) => setWeightUnit(e.target.value as WeightUnit)}
                >
                  <option value="KG">Kilograms (kg)</option>
                  <option value="LB">Pounds (lb)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-weight-date">Measured date</Label>
                <Input
                  id="pet-weight-date"
                  type="date"
                  value={weightRecordedAt}
                  onChange={(e) => setWeightRecordedAt(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pet-colour">Colour / coat</Label>
                <Input
                  id="pet-colour"
                  placeholder="e.g. Golden brown with white chest"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-sterilised">Neutered / spayed</Label>
                <select
                  id="pet-sterilised"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                  value={sterilisationStatus}
                  onChange={(e) => setSterilisationStatus(e.target.value as SterilisationStatus | '')}
                >
                  <option value="">Not specified</option>
                  <option value="STERILISED">Yes (Neutered / Spayed)</option>
                  <option value="NOT_STERILISED">No</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pet-microchip-status">Microchipped</Label>
                <select
                  id="pet-microchip-status"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                  value={microchipStatus}
                  onChange={(e) => setMicrochipStatus(e.target.value as MicrochipStatus | '')}
                >
                  <option value="">Not specified</option>
                  <option value="YES">Yes</option>
                  <option value="NO">No</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pet-marks">Distinguishing marks</Label>
              <textarea
                id="pet-marks"
                rows={2}
                className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
                placeholder="e.g. Small notch on left ear, white spot on tail tip"
                value={identifyingMarks}
                onChange={(e) => setIdentifyingMarks(e.target.value)}
              />
            </div>
          </Card>
        )}

        {step === 3 && (
          <Card className="space-y-5 p-6">
            <div>
              <h2 className="text-lg font-bold text-[#171717]">Step 3 — Pet parent preferences</h2>
              <p className="text-xs text-[#524E45]">
                Reuses your existing account information — no duplicate profiles created. All
                recommendations can be updated anytime in Profile Settings.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant={user?.email_verified ? 'success' : 'warning'}>
                Email: {user?.email ?? '—'} ({user?.email_verified ? 'Verified' : 'Unverified'})
              </Badge>
              <Badge variant={user?.phone_verified ? 'success' : 'neutral'}>
                Mobile: {user?.phone ?? '—'} ({user?.phone_verified ? 'Verified' : 'Pending SMS OTP'})
              </Badge>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="parent-name">Preferred name</Label>
                <Input
                  id="parent-name"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="parent-lang">Preferred language</Label>
                <select
                  id="parent-lang"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="parent-city">City</Label>
                <Input
                  id="parent-city"
                  placeholder="e.g. Indore"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="parent-state">State</Label>
                <Input
                  id="parent-state"
                  placeholder="e.g. Madhya Pradesh"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="parent-comm">Preferred communication method</Label>
                <select
                  id="parent-comm"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                  value={preferredContactMethod}
                  onChange={(e) => setPreferredContactMethod(e.target.value as PreferredContactMethod)}
                >
                  <option value="EMAIL">Email</option>
                  <option value="PHONE">Phone call</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="parent-emerg">Preferred emergency contact method</Label>
                <select
                  id="parent-emerg"
                  className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                  value={emergencyContactMethod}
                  onChange={(e) =>
                    setEmergencyContactMethod(e.target.value as EmergencyContactMethod | '')
                  }
                >
                  <option value="">Not specified</option>
                  {EMERGENCY_CONTACT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#171717]/15 bg-[#F3EBD8]/60 p-4 text-sm">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#164E41]">
                Notification Preferences (separate from marketing)
              </p>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyHealthReminders}
                  onChange={(e) => setNotifyHealthReminders(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#164E41]"
                />
                Health &amp; vaccination reminders
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyRecoveryAlerts}
                  onChange={(e) => setNotifyRecoveryAlerts(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#164E41]"
                />
                QR scan &amp; lost-pet recovery alerts
              </label>
              <div className="border-t border-[#171717]/10 pt-2.5">
                <label className="flex items-center gap-2.5 text-xs text-[#524E45] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#164E41]"
                  />
                  Optional: Send me Pawback product updates and offers (marketing consent)
                </label>
              </div>
            </div>
          </Card>
        )}

        {step === 4 && (
          <Card className="space-y-5 p-6">
            <div>
              <h2 className="text-lg font-bold text-[#171717]">Step 4 — Health information</h2>
              <p className="text-xs text-[#524E45]">
                Optional &amp; strictly private. Entries are stored as{' '}
                <strong>owner-reported &amp; unverified</strong> (never presented as a medical
                diagnosis and never shown on public QR pages).
              </p>
            </div>

            {/* Multiple Allergies */}
            <div className="space-y-2">
              <Label htmlFor="allergy-input">Known allergies (add multiple)</Label>
              <div className="flex gap-2">
                <Input
                  id="allergy-input"
                  placeholder="e.g. Chicken, Dust mites"
                  value={allergyDraft}
                  onChange={(e) => setAllergyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addChip(allergyDraft, knownAllergies, setKnownAllergies, setAllergyDraft)
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    addChip(allergyDraft, knownAllergies, setKnownAllergies, setAllergyDraft)
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              {knownAllergies.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {knownAllergies.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#171717]/25 bg-[#FCE5E4] px-3 py-1 text-xs font-bold text-[#171717]"
                    >
                      {item}
                      <button
                        type="button"
                        aria-label={`Remove ${item}`}
                        onClick={() => setKnownAllergies(knownAllergies.filter((x) => x !== item))}
                        className="cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Multiple Conditions */}
            <div className="space-y-2">
              <Label htmlFor="condition-input">Existing medical conditions (add multiple)</Label>
              <div className="flex gap-2">
                <Input
                  id="condition-input"
                  placeholder="e.g. Hip dysplasia, Thyroid issue"
                  value={conditionDraft}
                  onChange={(e) => setConditionDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addChip(
                        conditionDraft,
                        medicalConditions,
                        setMedicalConditions,
                        setConditionDraft,
                      )
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    addChip(
                      conditionDraft,
                      medicalConditions,
                      setMedicalConditions,
                      setConditionDraft,
                    )
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              {medicalConditions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {medicalConditions.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#171717]/25 bg-[#FFF3CD] px-3 py-1 text-xs font-bold text-[#171717]"
                    >
                      {item}
                      <button
                        type="button"
                        aria-label={`Remove ${item}`}
                        onClick={() =>
                          setMedicalConditions(medicalConditions.filter((x) => x !== item))
                        }
                        className="cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Dietary Restrictions */}
            <div className="space-y-2">
              <Label>Dietary restrictions</Label>
              <div className="flex flex-wrap gap-2">
                {DIETARY_RESTRICTION_OPTIONS.map((opt) => {
                  const selected = dietaryRestrictions.includes(opt.value)
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggleDietary(opt.value)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold cursor-pointer ${
                        selected
                          ? 'border-[#171717] bg-[#164E41] text-[#F3EBD8]'
                          : 'border-[#171717]/25 bg-white text-[#171717]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
              <textarea
                rows={2}
                aria-label="Dietary restriction notes"
                className="mt-2 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
                placeholder="Additional dietary notes (optional)…"
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
              />
            </div>

            <p className="rounded-xl bg-[#E6F1ED] px-3.5 py-2.5 text-xs text-[#164E41]">
              Vaccinations and private medical documents are managed in{' '}
              <strong>Pawback Health</strong> once your pet profile is created.
            </p>
          </Card>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pb-6">
          <div className="flex flex-wrap items-center gap-2.5">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={submitting}
                onClick={() => {
                  setErrorMsg(null)
                  setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev))
                }}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Button>
            ) : (
              <Link to="/dashboard/pets">
                <Button type="button" variant="outline" size="lg" disabled={submitting}>
                  Cancel
                </Button>
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {step < 4 && (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                isLoading={submitting}
                onClick={() => handleSubmit()}
              >
                Skip &amp; Save Pet Profile
              </Button>
            )}
            {step < 4 ? (
              <Button type="button" size="lg" onClick={goNext} disabled={submitting}>
                Continue
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : (
              <Button type="submit" size="lg" isLoading={submitting}>
                Save Pet Profile
              </Button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}
