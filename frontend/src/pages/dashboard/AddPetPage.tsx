import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Alert, Button, Card, Input, Label } from '@/components/ui'
import { PhotoUploadPicker } from '@/features/pets/PhotoUploadPicker'
import { petsApi } from '@/features/pets/petsApi'
import { ApiError } from '@/types/auth'
import type { PetGender, PetPayload, PetSpecies, SterilisationStatus } from '@/types/pet'

export function AddPetPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [name, setName] = useState('')
  const [species, setSpecies] = useState<PetSpecies>('DOG')
  const [breed, setBreed] = useState('')
  const [gender, setGender] = useState<PetGender | ''>('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [approximateAge, setApproximateAge] = useState('')
  const [colour, setColour] = useState('')
  const [identifyingMarks, setIdentifyingMarks] = useState('')
  const [microchipNumber, setMicrochipNumber] = useState('')
  const [sterilisationStatus, setSterilisationStatus] = useState<SterilisationStatus | ''>('')

  const [allergies, setAllergies] = useState('')
  const [medication, setMedication] = useState('')
  const [medicalNotes, setMedicalNotes] = useState('')
  const [publicMedicalNotes, setPublicMedicalNotes] = useState('')
  const [behaviourNotes, setBehaviourNotes] = useState('')
  const [publicHandling, setPublicHandling] = useState('')
  const [missingInstructions, setMissingInstructions] = useState('')

  // Privacy-first defaults (PRD §7.15)
  const [publicShowPhone, setPublicShowPhone] = useState(false)
  const [publicShowWhatsapp, setPublicShowWhatsapp] = useState(false)
  const [publicShowGender, setPublicShowGender] = useState(true)
  const [publicShowBreed, setPublicShowBreed] = useState(true)
  const [publicShowMedical, setPublicShowMedical] = useState(true)

  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setPhotoError(null)

    if (!name.trim()) {
      setErrorMsg('Please enter your pet’s name.')
      return
    }
    if (!photoFile) {
      setPhotoError('Please select a photograph of your pet (PRD §7.4).')
      setErrorMsg('A pet photograph is required to register a profile.')
      return
    }

    const payload: PetPayload = {
      name: name.trim(),
      species,
      breed: breed.trim() || null,
      gender: gender || null,
      date_of_birth: dateOfBirth || null,
      approximate_age: approximateAge.trim() || null,
      colour: colour.trim() || null,
      identifying_marks: identifyingMarks.trim() || null,
      microchip_number: microchipNumber.trim() || null,
      sterilisation_status: sterilisationStatus || null,
      allergies: allergies.trim() || null,
      medication: medication.trim() || null,
      medical_notes: medicalNotes.trim() || null,
      public_medical_notes: publicMedicalNotes.trim() || null,
      behaviour_notes: behaviourNotes.trim() || null,
      public_handling_instructions: publicHandling.trim() || null,
      missing_pet_instructions: missingInstructions.trim() || null,
      public_show_phone: publicShowPhone,
      public_show_whatsapp: publicShowWhatsapp,
      public_show_gender: publicShowGender,
      public_show_breed: publicShowBreed,
      public_show_medical: publicShowMedical,
    }

    setSubmitting(true)
    try {
      const pet = await petsApi.create(payload)
      let uploadWarning: string | undefined
      try {
        await petsApi.uploadPhoto(pet.id, photoFile)
      } catch (uploadErr) {
        uploadWarning =
          uploadErr instanceof ApiError
            ? `Profile created, but photo upload failed: ${uploadErr.message}`
            : 'Profile created, but photo upload failed. You can retry uploading from this page.'
      }
      queryClient.invalidateQueries({ queryKey: ['pets'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      navigate(`/dashboard/pets/${pet.id}`, {
        replace: true,
        state: uploadWarning ? { warning: uploadWarning } : undefined,
      })
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to register pet profile.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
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
          Only name, species, and photo are required. You can edit everything later anytime.
        </p>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* Section 1: Basic Info */}
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#171717]">1. Basic Information</h2>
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
              <Label htmlFor="pet-species">Species *</Label>
              <select
                id="pet-species"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                value={species}
                onChange={(e) => setSpecies(e.target.value as PetSpecies)}
              >
                <option value="DOG">Dog</option>
                <option value="CAT">Cat</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pet-breed">Breed</Label>
              <Input
                id="pet-breed"
                placeholder="e.g. Indie, Labrador, Persian"
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pet-gender">Gender</Label>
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
            <div className="space-y-1.5">
              <Label htmlFor="pet-dob">Date of birth</Label>
              <Input
                id="pet-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pet-age">Approximate age</Label>
              <Input
                id="pet-age"
                placeholder="e.g. 2 years"
                value={approximateAge}
                onChange={(e) => setApproximateAge(e.target.value)}
              />
            </div>
          </div>
        </Card>

        {/* Section 2: Photograph */}
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#171717]">2. Pet Photograph *</h2>
          <PhotoUploadPicker
            selectedFile={photoFile}
            onFileChange={(f) => {
              setPhotoFile(f)
              setPhotoError(null)
            }}
            error={photoError}
            disabled={submitting}
          />
        </Card>

        {/* Section 3: Identification */}
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#171717]">3. Identification Information</h2>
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
              <Label htmlFor="pet-microchip">Microchip number</Label>
              <Input
                id="pet-microchip"
                placeholder="Optional ISO microchip ID"
                value={microchipNumber}
                onChange={(e) => setMicrochipNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pet-sterilised">Sterilisation status</Label>
              <select
                id="pet-sterilised"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                value={sterilisationStatus}
                onChange={(e) => setSterilisationStatus(e.target.value as SterilisationStatus | '')}
              >
                <option value="">Not specified</option>
                <option value="STERILISED">Sterilised / Neutered</option>
                <option value="NOT_STERILISED">Not sterilised</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-marks">Identifying marks</Label>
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

        {/* Section 4: Medical Information */}
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#171717]">4. Medical Information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pet-allergies">Allergies</Label>
              <Input
                id="pet-allergies"
                placeholder="e.g. Chicken, dairy"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pet-medication">Daily medication</Label>
              <Input
                id="pet-medication"
                placeholder="e.g. Thyroid tablet twice daily"
                value={medication}
                onChange={(e) => setMedication(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-pub-med">Public medical warning (shown on QR page if enabled)</Label>
            <textarea
              id="pet-pub-med"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
              placeholder="Keep brief and helpful for finders, e.g. 'Needs daily heart medication.'"
              value={publicMedicalNotes}
              onChange={(e) => setPublicMedicalNotes(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-priv-med">Private medical notes (owner only)</Label>
            <textarea
              id="pet-priv-med"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
              placeholder="Vet details, vaccination notes, or conditions kept private"
              value={medicalNotes}
              onChange={(e) => setMedicalNotes(e.target.value)}
            />
          </div>
        </Card>

        {/* Section 5: Behaviour & Handling */}
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#171717]">5. Behaviour & Handling</h2>
          <div className="space-y-1.5">
            <Label htmlFor="pet-handling">Public handling instructions</Label>
            <textarea
              id="pet-handling"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
              placeholder="e.g. Friendly but shy with strangers. Approach calmly, do not chase."
              value={publicHandling}
              onChange={(e) => setPublicHandling(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-missing-msg">Instructions when marked missing</Label>
            <textarea
              id="pet-missing-msg"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
              placeholder="e.g. Please hold gently or stay nearby and call immediately."
              value={missingInstructions}
              onChange={(e) => setMissingInstructions(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pet-beh-priv">Private behaviour notes (owner only)</Label>
            <textarea
              id="pet-beh-priv"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
              value={behaviourNotes}
              onChange={(e) => setBehaviourNotes(e.target.value)}
            />
          </div>
        </Card>

        {/* Section 6: Public Visibility Privacy Controls */}
        <Card className="p-6 space-y-3">
          <h2 className="text-lg font-bold text-[#171717]">6. Public Profile Privacy Settings</h2>
          <p className="text-xs text-[#524E45]">
            Privacy is enabled by default. The found-pet report form is always available on active
            QR tags even when direct calling and WhatsApp are turned off.
          </p>
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            {[
              { label: 'Show direct CALL OWNER button', checked: publicShowPhone, set: setPublicShowPhone },
              { label: 'Show direct WhatsApp button', checked: publicShowWhatsapp, set: setPublicShowWhatsapp },
              { label: 'Show breed on public page', checked: publicShowBreed, set: setPublicShowBreed },
              { label: 'Show gender on public page', checked: publicShowGender, set: setPublicShowGender },
              { label: 'Show public medical warning', checked: publicShowMedical, set: setPublicShowMedical },
            ].map(({ label, checked, set }) => (
              <label
                key={label}
                className="flex items-center gap-2.5 rounded-xl border border-[#171717/20] bg-[#F3EBD8] px-3.5 py-3 text-sm text-[#171717] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => set(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#164E41]"
                />
                {label}
              </label>
            ))}
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-3 pb-6">
          <Button type="submit" size="lg" isLoading={submitting}>
            Save Pet Profile
          </Button>
          <Link to="/dashboard/pets">
            <Button type="button" variant="outline" size="lg" disabled={submitting}>
              Cancel
            </Button>
          </Link>
        </div>
      </form>
    </div>
  )
}
