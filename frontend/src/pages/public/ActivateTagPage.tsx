import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  LogIn,
  PawPrint,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { activationApi } from '@/features/activation/activationApi'
import { useAuth } from '@/features/auth/AuthContext'
import { usePageMeta } from '@/lib/usePageMeta'
import { petsApi } from '@/features/pets/petsApi'
import type { ActivateTagResponse, ClaimVerifyResponse } from '@/types/activation'
import { ApiError } from '@/types/auth'
import type { PetGender, PetSpecies } from '@/types/pet'

const CLAIM_SESSION_KEY = 'pawback:claim-session'

function readClaimSession(expectedToken?: string): ClaimVerifyResponse | null {
  try {
    const raw = window.sessionStorage.getItem(CLAIM_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ClaimVerifyResponse
    if (!parsed?.claim_session_token) return null
    if (expectedToken && parsed.public_token !== expectedToken) return null
    return parsed
  } catch {
    return null
  }
}

function saveClaimSession(session: ClaimVerifyResponse) {
  try {
    // Stores ONLY the short-lived signed JWT & non-secret display metadata — NEVER the raw claim code.
    window.sessionStorage.setItem(CLAIM_SESSION_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage errors
  }
}

function clearClaimSession() {
  try {
    window.sessionStorage.removeItem(CLAIM_SESSION_KEY)
  } catch {
    // Ignore storage errors
  }
}

function formatClaimCodeInput(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8)
  if (cleaned.length <= 4) return cleaned
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`
}

export function ActivateTagPage() {
  usePageMeta(
    'Enter Activation Code | PAWBACK',
    'Verify your concealed one-time Pawback activation code and link your QR pet ID tag to your pet profile.',
  )
  const { token = '' } = useParams<{ token?: string }>()
  const { isAuthenticated, user } = useAuth()
  const qc = useQueryClient()

  const [serialInput, setSerialInput] = useState('')
  const [claimCode, setClaimCode] = useState('')
  const [session, setSession] = useState<ClaimVerifyResponse | null>(() =>
    readClaimSession(token || undefined),
  )
  const [activated, setActivated] = useState<ActivateTagResponse | null>(null)

  const [petMode, setPetMode] = useState<'new' | 'existing'>('new')
  const [existingPetId, setExistingPetId] = useState('')
  const [petName, setPetName] = useState('')
  const [species, setSpecies] = useState<PetSpecies>('DOG')
  const [breed, setBreed] = useState('')
  const [gender, setGender] = useState<PetGender>('UNKNOWN')
  const [colour, setColour] = useState('')
  const [medicalNotes, setMedicalNotes] = useState('')
  const [handlingNotes, setHandlingNotes] = useState('')
  const [showPhone, setShowPhone] = useState(true)
  const [showWhatsapp, setShowWhatsapp] = useState(true)
  const [emergencyName, setEmergencyName] = useState('')
  const [emergencyPhone, setEmergencyPhone] = useState('')

  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: pets } = useQuery({
    queryKey: ['pets', 'activation'],
    queryFn: () => petsApi.list({ include_archived: false }),
    enabled: isAuthenticated && Boolean(session) && !activated,
  })

  useEffect(() => {
    if (pets && pets.length > 0 && !existingPetId) {
      setExistingPetId(pets[0].id)
    }
  }, [pets, existingPetId])

  useEffect(() => {
    if (user?.phone && !emergencyPhone) {
      setEmergencyPhone(user.phone)
    }
  }, [user, emergencyPhone])

  const returnPath = token ? `/activate/${token}` : '/activate/start'

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (!token && !serialInput.trim()) {
      setErrorMsg('Please enter the tag serial number printed on your package card.')
      return
    }
    if (claimCode.replace(/[^A-Za-z0-9]/g, '').length < 6) {
      setErrorMsg('Please enter the 8-character claim code from inside your sealed package.')
      return
    }
    setBusy(true)
    try {
      const resp = await activationApi.verifyClaimCode({
        public_token: token || undefined,
        serial_number: token ? undefined : serialInput.trim().toUpperCase(),
        claim_code: claimCode.trim(),
      })
      saveClaimSession(resp)
      setSession(resp)
      // Immediately wipe raw claim code from React state after verification succeeds.
      setClaimCode('')
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Could not verify your claim code. Please check and try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    setErrorMsg(null)

    if (petMode === 'existing' && !existingPetId) {
      setErrorMsg('Please select one of your pets to link this tag.')
      return
    }
    if (petMode === 'new' && !petName.trim()) {
      setErrorMsg('Please enter your pet’s name.')
      return
    }

    setBusy(true)
    try {
      const resp = await activationApi.claimTag({
        claim_session_token: session.claim_session_token,
        existing_pet_id: petMode === 'existing' ? existingPetId : undefined,
        new_pet:
          petMode === 'new'
            ? {
                name: petName.trim(),
                species,
                breed: breed.trim() || undefined,
                gender,
                colour: colour.trim() || undefined,
                public_medical_notes: medicalNotes.trim() || undefined,
                public_handling_instructions: handlingNotes.trim() || undefined,
                public_show_phone: showPhone,
                public_show_whatsapp: showWhatsapp,
                public_show_medical: true,
                public_show_breed: true,
                public_show_gender: gender !== 'UNKNOWN',
                emergency_contact_name: emergencyName.trim() || undefined,
                emergency_contact_phone: emergencyPhone.trim() || undefined,
              }
            : undefined,
      })
      clearClaimSession()
      setSession(null)
      setActivated(resp)
      qc.invalidateQueries({ queryKey: ['my-tags'] })
      qc.invalidateQueries({ queryKey: ['pets'] })
      qc.invalidateQueries({ queryKey: ['public-pet', resp.public_token] })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CLAIM_SESSION_EXPIRED') {
        clearClaimSession()
        setSession(null)
      }
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Unable to activate this tag right now.',
      )
    } finally {
      setBusy(false)
    }
  }

  const handleResetSession = () => {
    clearClaimSession()
    setSession(null)
    setErrorMsg(null)
  }

  return (
    <div className="min-h-screen bg-[#F3EBD8] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#FFD000] shadow-[3px_3px_0_0_#171717]">
            <KeyRound className="h-6 w-6 text-[#171717]" aria-hidden="true" />
          </div>
          <h1 className="font-editorial text-4xl uppercase tracking-tight text-[#171717]">
            Activate Your Tag
          </h1>
          <p className="text-sm text-[#524E45]">
            Link a sealed Pawback tag to your account and pet profile using the concealed one-time
            claim code inside the package.{' '}
            <Link to="/activate" className="font-bold text-[#164E41] underline">
              Need help?
            </Link>
          </p>
        </div>

        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {/* STEP 4: ACTIVATED SUCCESS */}
        {activated && (
          <Card className="p-7 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#171717] bg-[#164E41] text-[#FFD000]">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-editorial text-3xl uppercase text-[#171717]">
                Your Pawback tag is active.
              </h2>
              <p className="mt-2 text-sm text-[#524E45]">
                Tag <span className="font-mono font-bold text-[#164E41]">{activated.serial_number}</span>{' '}
                is now protecting <strong>{activated.pet_name}</strong>. Anyone who scans the QR
                code can reach you right away.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link to={`/dashboard/pets/${activated.pet_id}`} className="flex-1">
                <Button size="lg" className="w-full">
                  <PawPrint className="h-4 w-4" aria-hidden="true" />
                  Manage Pet Profile
                </Button>
              </Link>
              <Link to={`/p/${activated.public_token}`} className="flex-1">
                <Button variant="outline" size="lg" className="w-full">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  View Public Tag
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {/* STEP 1: CLAIM CODE VERIFICATION */}
        {!activated && !session && (
          <Card className="p-6 sm:p-8 space-y-5">
            <div className="flex items-start gap-3 rounded-2xl border border-[#171717]/20 bg-[#FFFDF7] p-4 text-xs text-[#524E45]">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#164E41]" aria-hidden="true" />
              <p>
                For your security, the claim code is single-use and permanently erased once your tag
                is activated. Do not use a retail tag whose tamper-evident seal was already opened.
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-4">
              {!token && (
                <div className="space-y-1.5">
                  <Label htmlFor="act-serial">Tag Serial Number *</Label>
                  <Input
                    id="act-serial"
                    placeholder="PB-XXXXXXXXXX"
                    value={serialInput}
                    onChange={(e) => setSerialInput(e.target.value.toUpperCase())}
                    autoComplete="off"
                    disabled={busy}
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="act-claim-code">One-Time Claim Code *</Label>
                <Input
                  id="act-claim-code"
                  placeholder="XXXX-XXXX"
                  value={claimCode}
                  onChange={(e) => setClaimCode(formatClaimCodeInput(e.target.value))}
                  autoComplete="one-time-code"
                  className="font-mono text-lg tracking-widest uppercase"
                  disabled={busy}
                />
                <p className="text-xs text-[#524E45]">
                  Found under the peel/scratch label on the card inside your package.
                </p>
              </div>

              <Button type="submit" size="lg" className="w-full" isLoading={busy}>
                Verify Claim Code
              </Button>
            </form>
          </Card>
        )}

        {/* STEP 2: SIGN IN / REGISTER PROMPT */}
        {!activated && session && !isAuthenticated && (
          <Card className="p-6 sm:p-8 space-y-5 text-center">
            <Badge variant="success">Claim Code Verified</Badge>
            <div>
              <h2 className="font-display text-2xl font-extrabold text-[#171717]">
                Sign in to finish activating
              </h2>
              <p className="mt-2 text-sm text-[#524E45]">
                Your verified session for tag{' '}
                <span className="font-mono font-bold text-[#164E41]">{session.serial_number}</span>{' '}
                is ready. Sign in or create a free Pawback account to link your pet.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                to="/login"
                state={{ from: { pathname: returnPath } }}
                className="flex-1"
              >
                <Button size="lg" className="w-full">
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Sign In
                </Button>
              </Link>
              <Link
                to="/register"
                state={{ from: { pathname: returnPath } }}
                className="flex-1"
              >
                <Button variant="outline" size="lg" className="w-full">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Create Account
                </Button>
              </Link>
            </div>
            <button
              type="button"
              onClick={handleResetSession}
              className="text-xs font-semibold text-[#524E45] underline hover:text-[#171717]"
            >
              Use a different tag
            </button>
          </Card>
        )}

        {/* STEP 3: LINK EXISTING PET OR CREATE NEW PET */}
        {!activated && session && isAuthenticated && (
          <Card className="p-6 sm:p-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#171717]/15 pb-4">
              <div>
                <Badge variant="success">Verified • {session.serial_number}</Badge>
                <h2 className="mt-2 font-display text-xl font-extrabold text-[#171717]">
                  Connect your pet profile
                </h2>
              </div>
              <button
                type="button"
                onClick={handleResetSession}
                className="text-xs font-semibold text-[#524E45] underline hover:text-[#171717]"
              >
                Change tag
              </button>
            </div>

            {pets && pets.length > 0 && (
              <div className="grid grid-cols-2 gap-2 rounded-2xl border-2 border-[#171717] bg-[#F3EBD8] p-1">
                <button
                  type="button"
                  onClick={() => setPetMode('new')}
                  className={`rounded-xl px-3 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    petMode === 'new' ? 'bg-[#164E41] text-[#F3EBD8]' : 'text-[#171717]'
                  }`}
                >
                  New Pet
                </button>
                <button
                  type="button"
                  onClick={() => setPetMode('existing')}
                  className={`rounded-xl px-3 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
                    petMode === 'existing' ? 'bg-[#164E41] text-[#F3EBD8]' : 'text-[#171717]'
                  }`}
                >
                  Existing Pet
                </button>
              </div>
            )}

            <form onSubmit={handleActivate} className="space-y-4">
              {petMode === 'existing' && pets && pets.length > 0 ? (
                <div className="space-y-1.5">
                  <Label htmlFor="act-existing-pet">Select your pet</Label>
                  <select
                    id="act-existing-pet"
                    className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3.5 text-sm"
                    value={existingPetId}
                    onChange={(e) => setExistingPetId(e.target.value)}
                  >
                    {pets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.species})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="act-pet-name">Pet Name *</Label>
                      <Input
                        id="act-pet-name"
                        placeholder="e.g. Coco"
                        value={petName}
                        onChange={(e) => setPetName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="act-species">Species *</Label>
                      <select
                        id="act-species"
                        className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3.5 text-sm"
                        value={species}
                        onChange={(e) => setSpecies(e.target.value as PetSpecies)}
                      >
                        <option value="DOG">Dog</option>
                        <option value="CAT">Cat</option>
                        <option value="OTHER">Other Pet</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="act-breed">Breed</Label>
                      <Input
                        id="act-breed"
                        value={breed}
                        onChange={(e) => setBreed(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="act-colour">Colour</Label>
                      <Input
                        id="act-colour"
                        value={colour}
                        onChange={(e) => setColour(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="act-gender">Gender</Label>
                      <select
                        id="act-gender"
                        className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3.5 text-sm"
                        value={gender}
                        onChange={(e) => setGender(e.target.value as PetGender)}
                      >
                        <option value="UNKNOWN">Not specified</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="act-medical">Medical Warning (optional, public)</Label>
                    <Input
                      id="act-medical"
                      placeholder="e.g. Diabetic — needs insulin"
                      value={medicalNotes}
                      onChange={(e) => setMedicalNotes(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="act-handling">Handling Note (optional, public)</Label>
                    <Input
                      id="act-handling"
                      placeholder="e.g. Friendly, approach calmly"
                      value={handlingNotes}
                      onChange={(e) => setHandlingNotes(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="act-ec-name">Emergency Contact Name</Label>
                      <Input
                        id="act-ec-name"
                        value={emergencyName}
                        onChange={(e) => setEmergencyName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="act-ec-phone">Emergency Contact Phone</Label>
                      <Input
                        id="act-ec-phone"
                        value={emergencyPhone}
                        onChange={(e) => setEmergencyPhone(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs font-medium text-[#171717]">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showPhone}
                        onChange={(e) => setShowPhone(e.target.checked)}
                      />
                      Show Call button on public tag
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showWhatsapp}
                        onChange={(e) => setShowWhatsapp(e.target.checked)}
                      />
                      Show WhatsApp button on public tag
                    </label>
                  </div>
                </>
              )}

              <Button type="submit" size="lg" className="w-full" isLoading={busy}>
                Activate Tag Now
              </Button>
            </form>
          </Card>
        )}
      </div>
    </div>
  )
}
