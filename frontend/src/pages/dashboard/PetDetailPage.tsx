import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  HeartPulse,
  PawPrint,
  Plus,
  QrCode,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { healthApi } from '@/features/health/healthApi'
import { EmergencyContactsPanel } from '@/features/pets/EmergencyContactsPanel'
import { PhotoUploadPicker } from '@/features/pets/PhotoUploadPicker'
import { petsApi } from '@/features/pets/petsApi'
import {
  computePetProfileCompleteness,
  DIETARY_RESTRICTION_OPTIONS,
  formatDietaryLabel,
  formatMicrochipStatus,
  formatSterilisationStatus,
  SPECIES_OPTIONS,
} from '@/features/pets/petProfileOptions'
import { formatSpecies, PetStatusBadge } from '@/features/pets/PetStatusBadge'
import { recoveryApi } from '@/features/recovery/recoveryApi'
import { formatDate } from '@/lib/utils'
import { ApiError } from '@/types/auth'
import type {
  DietaryRestriction,
  MicrochipStatus,
  Pet,
  PetGender,
  PetPayload,
  PetSpecies,
  SterilisationStatus,
  WeightUnit,
} from '@/types/pet'

export function PetDetailPage() {
  const { id: petId = '' } = useParams<{ id: string }>()
  const location = useLocation()
  const queryClient = useQueryClient()

  const initialWarning = (location.state as { warning?: string } | null)?.warning ?? null
  const [bannerMsg, setBannerMsg] = useState<string | null>(initialWarning)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [newPhotoFile, setNewPhotoFile] = useState<File | null>(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [confirmLost, setConfirmLost] = useState(false)
  const [lostNote, setLostNote] = useState('')
  const [confirmRecover, setConfirmRecover] = useState(false)
  const [newAllergy, setNewAllergy] = useState('')
  const [newCondition, setNewCondition] = useState('')

  const { data: pet, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['pet', petId],
    queryFn: () => petsApi.get(petId),
    enabled: Boolean(petId),
  })

  const { data: allergyEvents } = useQuery({
    queryKey: ['medical-events', petId, 'ALLERGY'],
    queryFn: () => healthApi.listEvents(petId, 'ALLERGY'),
    enabled: Boolean(petId),
    retry: false,
  })

  const { data: conditionEvents } = useQuery({
    queryKey: ['medical-events', petId, 'CONDITION'],
    queryFn: () => healthApi.listEvents(petId, 'CONDITION'),
    enabled: Boolean(petId),
    retry: false,
  })

  const [form, setForm] = useState<PetPayload | null>(null)

  useEffect(() => {
    if (pet) {
      setForm(toPayload(pet))
    }
  }, [pet])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['pet', petId] })
    queryClient.invalidateQueries({ queryKey: ['pets'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    queryClient.invalidateQueries({ queryKey: ['medical-events', petId] })
  }

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<PetPayload>) => petsApi.update(petId, payload),
    onSuccess: () => {
      setErrorMsg(null)
      setBannerMsg('Pet profile saved.')
      setIsEditing(false)
      invalidateAll()
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save changes.')
    },
  })

  const addHealthEntry = useMutation({
    mutationFn: (args: { category: 'ALLERGY' | 'CONDITION'; title: string }) =>
      healthApi.createEvent(petId, {
        event_category: args.category,
        title: args.title.trim(),
        event_date: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: (_data, vars) => {
      if (vars.category === 'ALLERGY') setNewAllergy('')
      if (vars.category === 'CONDITION') setNewCondition('')
      setErrorMsg(null)
      setBannerMsg(
        `Added owner-reported ${vars.category === 'ALLERGY' ? 'allergy' : 'condition'} (unverified).`,
      )
      queryClient.invalidateQueries({ queryKey: ['medical-events', petId] })
      queryClient.invalidateQueries({ queryKey: ['health-overview', petId] })
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to add health entry.')
    },
  })

  const archiveHealthEntry = useMutation({
    mutationFn: (eventId: string) => healthApi.archiveEvent(petId, eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medical-events', petId] })
      queryClient.invalidateQueries({ queryKey: ['health-overview', petId] })
    },
  })

  const photoMutation = useMutation({
    mutationFn: (file: File) => petsApi.uploadPhoto(petId, file),
    onSuccess: () => {
      setNewPhotoFile(null)
      setErrorMsg(null)
      setBannerMsg('Pet photograph uploaded securely.')
      invalidateAll()
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to upload photograph.')
    },
  })

  const archiveMutation = useMutation({
    mutationFn: () => petsApi.archive(petId),
    onSuccess: () => {
      setConfirmArchive(false)
      setIsEditing(false)
      setBannerMsg('Pet profile archived. Historical records remain preserved.')
      invalidateAll()
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to archive pet.')
    },
  })

  const lostMutation = useMutation({
    mutationFn: () =>
      recoveryApi.activateLostMode(petId, {
        note: lostNote.trim() || undefined,
      }),
    onSuccess: () => {
      setConfirmLost(false)
      setLostNote('')
      setErrorMsg(null)
      setBannerMsg(
        'Lost Mode activated! The public QR page now displays a prominent MISSING PET alert.',
      )
      invalidateAll()
      queryClient.invalidateQueries({ queryKey: ['pet-scans', petId] })
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to activate lost mode.')
    },
  })

  const recoverMutation = useMutation({
    mutationFn: () => recoveryApi.markRecovered(petId, { note: 'Marked recovered by owner.' }),
    onSuccess: () => {
      setConfirmRecover(false)
      setErrorMsg(null)
      setBannerMsg('Wonderful news — pet marked as RECOVERED.')
      invalidateAll()
      queryClient.invalidateQueries({ queryKey: ['pet-scans', petId] })
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to mark recovered.')
    },
  })

  if (isLoading) return <LoadingState label="Loading pet profile…" />
  if (isError || !pet) {
    return (
      <ErrorState
        title="Could not load pet profile"
        message={error instanceof Error ? error.message : 'Pet not found or access denied.'}
        onRetry={() => refetch()}
      />
    )
  }

  const isArchived = pet.status === 'ARCHIVED'
  const completeness = computePetProfileCompleteness(pet, {
    allergyEventCount: allergyEvents?.length ?? 0,
    conditionEventCount: conditionEvents?.length ?? 0,
  })

  const toggleFormDietary = (code: DietaryRestriction) => {
    if (!form) return
    const current = form.dietary_restrictions ?? []
    const next = current.includes(code)
      ? current.filter((item) => item !== code)
      : [...current, code]
    setForm({ ...form, dietary_restrictions: next.length > 0 ? next : null })
  }

  const formattedWeight =
    pet.weight_value != null && pet.weight_value !== ''
      ? `${pet.weight_value} ${(pet.weight_unit ?? 'KG').toLowerCase()}${
          pet.weight_recorded_at ? ` (recorded ${pet.weight_recorded_at})` : ''
        }`
      : null

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/dashboard/pets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E45] hover:text-[#164E41]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Pets
        </Link>
      </div>

      {bannerMsg && (
        <Alert variant={initialWarning && bannerMsg === initialWarning ? 'warning' : 'success'}>
          {bannerMsg}
        </Alert>
      )}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {/* Header Card */}
      <Card className="p-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          <div className="h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-[#171717/20] bg-[#FFD000/35]">
            {pet.photo_url ? (
              <img src={pet.photo_url} alt={pet.name} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#164E41]/40">
                <PawPrint className="h-12 w-12" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">{pet.name}</h1>
              <PetStatusBadge status={pet.status} />
              {pet.pet_code && (
                <Badge variant="neutral" className="font-mono">
                  ID: {pet.pet_code}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-[#524E45]">
              {formatSpecies(pet.species)}
              {pet.breed ? ` • ${pet.breed}` : ''}
              {pet.gender ? ` • ${pet.gender.charAt(0) + pet.gender.slice(1).toLowerCase()}` : ''}
              {pet.date_of_birth
                ? ` • Born ${pet.date_of_birth} (confirmed)`
                : pet.approximate_age
                  ? ` • ~${pet.approximate_age} (estimated)`
                  : ''}
            </p>
            <p className="mt-1 text-xs text-[#524E45]">
              Registered {formatDate(pet.created_at)}
              {pet.archived_at ? ` • Archived ${formatDate(pet.archived_at)}` : ''}
            </p>

            <div className="mt-3 max-w-xs">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#524E45]">
                <span>Profile completeness ({completeness.filled}/{completeness.total})</span>
                <span>{completeness.percent}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#171717]/10">
                <div
                  className="h-full rounded-full bg-[#164E41] transition-all"
                  style={{ width: `${completeness.percent}%` }}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              {!isArchived && !isEditing && (
                <Button variant="primary" size="sm" onClick={() => setIsEditing(true)}>
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                  Edit Profile
                </Button>
              )}
              <Link to={`/dashboard/pets/${pet.id}/qr`}>
                <Button variant="outline" size="sm">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Manage QR Tags
                </Button>
              </Link>
              <Link to={`/dashboard/pets/${pet.id}/health`}>
                <Button variant="outline" size="sm">
                  <HeartPulse className="h-4 w-4" aria-hidden="true" />
                  Pawback Health
                </Button>
              </Link>
              <Link to={`/dashboard/pets/${pet.id}/identity`}>
                <Button variant="outline" size="sm">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Caregivers &amp; ID
                </Button>
              </Link>
              <Link to={`/dashboard/pets/${pet.id}/recovery`}>
                <Button variant="outline" size="sm">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                  Scans & Reports
                </Button>
              </Link>
              {!isArchived && pet.status !== 'MISSING' && !confirmLost && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setConfirmArchive(false)
                    setConfirmRecover(false)
                    setConfirmLost(true)
                  }}
                >
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Activate Lost Mode
                </Button>
              )}
              {!isArchived && pet.status === 'MISSING' && !confirmRecover && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setConfirmArchive(false)
                    setConfirmLost(false)
                    setConfirmRecover(true)
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Mark Recovered
                </Button>
              )}
              {!isArchived && !confirmArchive && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[#C91C18] hover:bg-[#FCE5E4]"
                  onClick={() => {
                    setConfirmLost(false)
                    setConfirmRecover(false)
                    setConfirmArchive(true)
                  }}
                >
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  Archive
                </Button>
              )}
            </div>

            {confirmLost && (
              <div className="mt-4 space-y-3 rounded-xl border border-[#C91C18]/40 bg-[#FCE5E4]/70 p-4 text-sm">
                <p className="font-semibold text-[#B32D2D]">
                  Activate Lost Mode for {pet.name}?
                </p>
                <p className="text-xs text-[#171717]">
                  This highlights a prominent MISSING PET alert on {pet.name}’s public QR page and
                  enables scan email notifications. Your home address remains private.
                </p>
                <Input
                  placeholder="Optional note (e.g. Last seen near Indiranagar park)"
                  value={lostNote}
                  onChange={(e) => setLostNote(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    isLoading={lostMutation.isPending}
                    onClick={() => lostMutation.mutate()}
                  >
                    Confirm Missing Alert
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmLost(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {confirmRecover && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#164E41]/40 bg-[#D9EAE3] p-3.5 text-sm">
                <span className="text-[#1C6442]">
                  Mark <strong>{pet.name}</strong> as safely recovered?
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={recoverMutation.isPending}
                  onClick={() => recoverMutation.mutate()}
                >
                  Confirm Recovered
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmRecover(false)}>
                  Cancel
                </Button>
              </div>
            )}

            {confirmArchive && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#C91C18]/30 bg-[#FCE5E4]/60 p-3.5 text-sm">
                <span className="text-[#171717]">
                  Archive <strong>{pet.name}</strong>? Historical records are preserved.
                </span>
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={archiveMutation.isPending}
                  onClick={() => archiveMutation.mutate()}
                >
                  Confirm Archive
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmArchive(false)}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Photo Uploader */}
        {!isArchived && (
          <div className="mt-6 border-t border-[#171717/20] pt-6">
            <PhotoUploadPicker
              compact
              existingUrl={pet.photo_url}
              selectedFile={newPhotoFile}
              onFileChange={setNewPhotoFile}
              disabled={photoMutation.isPending}
            />
            {newPhotoFile && (
              <div className="mt-3">
                <Button
                  size="sm"
                  isLoading={photoMutation.isPending}
                  onClick={() => photoMutation.mutate(newPhotoFile)}
                >
                  Upload Selected Photo
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Edit Form OR Read View */}
      {isEditing && form ? (
        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#171717]">Edit Pet Details</h2>
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Pet name *</Label>
              <Input
                id="edit-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-species">Pet type *</Label>
              <select
                id="edit-species"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                value={form.species}
                onChange={(e) => setForm({ ...form, species: e.target.value as PetSpecies })}
              >
                {SPECIES_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-breed">Breed</Label>
              <Input
                id="edit-breed"
                placeholder="Unknown, Mixed breed, etc."
                value={form.breed ?? ''}
                onChange={(e) => setForm({ ...form, breed: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-gender">Sex</Label>
              <select
                id="edit-gender"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                value={form.gender ?? ''}
                onChange={(e) =>
                  setForm({ ...form, gender: (e.target.value as PetGender) || null })
                }
              >
                <option value="">Not specified</option>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-dob">Confirmed date of birth</Label>
              <Input
                id="edit-dob"
                type="date"
                value={form.date_of_birth ?? ''}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-age">Estimated / approximate age</Label>
              <Input
                id="edit-age"
                placeholder="e.g. 2 years"
                value={form.approximate_age ?? ''}
                onChange={(e) => setForm({ ...form, approximate_age: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-weight">Weight</Label>
              <Input
                id="edit-weight"
                type="number"
                min="0.1"
                max="500"
                step="0.1"
                value={form.weight_value ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    weight_value: e.target.value ? Number(e.target.value) : null,
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-weight-unit">Weight unit</Label>
              <select
                id="edit-weight-unit"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                value={form.weight_unit ?? 'KG'}
                onChange={(e) => setForm({ ...form, weight_unit: e.target.value as WeightUnit })}
              >
                <option value="KG">Kilograms (kg)</option>
                <option value="LB">Pounds (lb)</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-weight-date">Weight recorded date</Label>
              <Input
                id="edit-weight-date"
                type="date"
                value={form.weight_recorded_at ?? ''}
                onChange={(e) => setForm({ ...form, weight_recorded_at: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-colour">Colour / coat</Label>
              <Input
                id="edit-colour"
                value={form.colour ?? ''}
                onChange={(e) => setForm({ ...form, colour: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-sterilised">Neutered / spayed</Label>
              <select
                id="edit-sterilised"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                value={form.sterilisation_status ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sterilisation_status: (e.target.value as SterilisationStatus) || null,
                  })
                }
              >
                <option value="">Not specified</option>
                <option value="STERILISED">Yes (Neutered / Spayed)</option>
                <option value="NOT_STERILISED">No</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-microchip-status">Microchipped</Label>
              <select
                id="edit-microchip-status"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm"
                value={form.microchip_status ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    microchip_status: (e.target.value as MicrochipStatus) || null,
                  })
                }
              >
                <option value="">Not specified</option>
                <option value="YES">Yes</option>
                <option value="NO">No</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-marks">Distinguishing marks</Label>
              <textarea
                id="edit-marks"
                rows={2}
                className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm"
                value={form.identifying_marks ?? ''}
                onChange={(e) => setForm({ ...form, identifying_marks: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-microchip-num">Microchip number (optional, existing field)</Label>
              <Input
                id="edit-microchip-num"
                value={form.microchip_number ?? ''}
                onChange={(e) => setForm({ ...form, microchip_number: e.target.value || null })}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#171717]/15 bg-[#FFFDF7] p-4">
            <Label>Dietary restrictions (private &amp; owner-reported)</Label>
            <div className="flex flex-wrap gap-1.5">
              {DIETARY_RESTRICTION_OPTIONS.map((opt) => {
                const selected = (form.dietary_restrictions ?? []).includes(opt.value)
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleFormDietary(opt.value)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-bold cursor-pointer ${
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
              id="edit-dietary-notes"
              rows={2}
              aria-label="Dietary restriction notes"
              placeholder="Free-text dietary notes…"
              className="mt-2 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2 text-sm"
              value={form.dietary_restrictions_notes ?? ''}
              onChange={(e) =>
                setForm({ ...form, dietary_restrictions_notes: e.target.value || null })
              }
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-allergies">Allergies (summary note)</Label>
              <Input
                id="edit-allergies"
                value={form.allergies ?? ''}
                onChange={(e) => setForm({ ...form, allergies: e.target.value || null })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-medication">Daily medication (existing optional field)</Label>
              <Input
                id="edit-medication"
                value={form.medication ?? ''}
                onChange={(e) => setForm({ ...form, medication: e.target.value || null })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-pub-med">Public medical warning</Label>
            <textarea
              id="edit-pub-med"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm"
              value={form.public_medical_notes ?? ''}
              onChange={(e) =>
                setForm({ ...form, public_medical_notes: e.target.value || null })
              }
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-handling">Public handling instructions</Label>
            <textarea
              id="edit-handling"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm"
              value={form.public_handling_instructions ?? ''}
              onChange={(e) =>
                setForm({ ...form, public_handling_instructions: e.target.value || null })
              }
            />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {(
              [
                ['public_show_phone', 'Show CALL OWNER button'],
                ['public_show_whatsapp', 'Show WhatsApp button'],
                ['public_show_breed', 'Show breed publicly'],
                ['public_show_gender', 'Show sex publicly'],
                ['public_show_medical', 'Show medical warning publicly'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2 rounded-xl border border-[#171717/20] bg-[#F3EBD8] px-3 py-2.5 text-sm cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[key])}
                  onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#164E41]"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="flex gap-2.5 pt-2">
            <Button
              isLoading={updateMutation.isPending}
              onClick={() => updateMutation.mutate(form)}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              Save Changes
            </Button>
            <Button variant="outline" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#171717]">Identification &amp; Details</h2>
            <DetailRow label="Weight" value={formattedWeight} />
            <DetailRow label="Colour" value={pet.colour} />
            <DetailRow label="Distinguishing marks" value={pet.identifying_marks} />
            <DetailRow
              label="Neutered / spayed"
              value={formatSterilisationStatus(pet.sterilisation_status)}
            />
            <DetailRow
              label="Microchipped"
              value={formatMicrochipStatus(pet.microchip_status)}
            />
            <DetailRow label="Microchip ID" value={pet.microchip_number} />
            <DetailRow label="Public medical warning" value={pet.public_medical_notes} />
            <DetailRow label="Public handling tips" value={pet.public_handling_instructions} />
          </Card>

          <Card className="p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#171717]">Public Privacy Settings</h2>
            <div className="flex flex-wrap gap-2">
              <Badge variant={pet.public_show_phone ? 'warning' : 'success'}>
                Direct Call: {pet.public_show_phone ? 'Public' : 'Hidden'}
              </Badge>
              <Badge variant={pet.public_show_whatsapp ? 'warning' : 'success'}>
                WhatsApp: {pet.public_show_whatsapp ? 'Public' : 'Hidden'}
              </Badge>
              <Badge variant={pet.public_show_breed ? 'default' : 'neutral'}>
                Breed: {pet.public_show_breed ? 'Shown' : 'Hidden'}
              </Badge>
              <Badge variant={pet.public_show_gender ? 'default' : 'neutral'}>
                Sex: {pet.public_show_gender ? 'Shown' : 'Hidden'}
              </Badge>
              <Badge variant={pet.public_show_medical ? 'default' : 'neutral'}>
                Medical Warning: {pet.public_show_medical ? 'Shown' : 'Hidden'}
              </Badge>
            </div>
            <p className="pt-2 text-xs text-[#524E45]">
              Private health details, allergies, dietary notes, and owner account details are never
              exposed on public QR pages.
            </p>
            <DetailRow label="Medication (private)" value={pet.medication} />
            <DetailRow label="Private medical notes" value={pet.medical_notes} />
            <DetailRow label="Private behaviour notes" value={pet.behaviour_notes} />
          </Card>
        </div>
      )}

      {/* Private Health Snapshot (owner-reported multi-entry allergies, conditions & dietary) */}
      <Card className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#171717]">Private Health Summary</h2>
            <p className="text-xs text-[#524E45]">
              Owner-reported entries (marked unverified; not a medical diagnosis). Never shown on
              public QR pages.
            </p>
          </div>
          <Link to={`/dashboard/pets/${pet.id}/health`}>
            <Button variant="outline" size="sm">
              <HeartPulse className="h-4 w-4" aria-hidden="true" />
              Vaccinations &amp; Documents
            </Button>
          </Link>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {/* Multiple Allergies */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171717]">
              Known Allergies
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(allergyEvents ?? []).length === 0 && !pet.allergies && (
                <span className="text-xs text-[#524E45]">None recorded.</span>
              )}
              {(allergyEvents ?? []).map((ev) => (
                <span
                  key={ev.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#171717]/20 bg-[#FCE5E4] px-2.5 py-1 text-xs font-bold text-[#171717]"
                >
                  {ev.title}
                  <span className="text-[10px] font-normal text-[#524E45]">
                    {ev.verification_status === 'VET_VERIFIED' ? 'vet' : 'owner'}
                  </span>
                  {!isArchived && (
                    <button
                      type="button"
                      aria-label={`Archive allergy ${ev.title}`}
                      onClick={() => archiveHealthEntry.mutate(ev.id)}
                      className="cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </span>
              ))}
              {pet.allergies && (allergyEvents ?? []).length === 0 && (
                <span className="text-xs text-[#171717]">{pet.allergies}</span>
              )}
            </div>
            {!isArchived && (
              <div className="flex gap-2">
                <Input
                  placeholder="Add allergy…"
                  aria-label="Add known allergy"
                  value={newAllergy}
                  onChange={(e) => setNewAllergy(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!newAllergy.trim() || addHealthEntry.isPending}
                  onClick={() => addHealthEntry.mutate({ category: 'ALLERGY', title: newAllergy })}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>

          {/* Multiple Conditions */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171717]">
              Existing Medical Conditions
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(conditionEvents ?? []).length === 0 && (
                <span className="text-xs text-[#524E45]">None recorded.</span>
              )}
              {(conditionEvents ?? []).map((ev) => (
                <span
                  key={ev.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#171717]/20 bg-[#FFF3CD] px-2.5 py-1 text-xs font-bold text-[#171717]"
                >
                  {ev.title}
                  <span className="text-[10px] font-normal text-[#524E45]">
                    {ev.verification_status === 'VET_VERIFIED' ? 'vet' : 'owner'}
                  </span>
                  {!isArchived && (
                    <button
                      type="button"
                      aria-label={`Archive condition ${ev.title}`}
                      onClick={() => archiveHealthEntry.mutate(ev.id)}
                      className="cursor-pointer"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {!isArchived && (
              <div className="flex gap-2">
                <Input
                  placeholder="Add medical condition…"
                  aria-label="Add medical condition"
                  value={newCondition}
                  onChange={(e) => setNewCondition(e.target.value)}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!newCondition.trim() || addHealthEntry.isPending}
                  onClick={() =>
                    addHealthEntry.mutate({ category: 'CONDITION', title: newCondition })
                  }
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#171717]/10 pt-4 space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#171717]">
            Dietary Restrictions
          </h3>
          {(pet.dietary_restrictions ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {(pet.dietary_restrictions ?? []).map((code) => (
                <Badge key={code} variant="neutral">
                  {formatDietaryLabel(code)}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#524E45]">None specified.</p>
          )}
          {pet.dietary_restrictions_notes && (
            <p className="text-xs text-[#171717]">{pet.dietary_restrictions_notes}</p>
          )}
        </div>
      </Card>

      {/* Emergency Contacts */}
      <EmergencyContactsPanel
        petId={pet.id}
        contacts={pet.emergency_contacts}
        disabled={isArchived}
      />
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="text-sm">
      <span className="font-medium text-[#524E45]">{label}: </span>
      <span className="text-[#171717]">{value || '—'}</span>
    </div>
  )
}

function toPayload(pet: Pet): PetPayload {
  return {
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    gender: pet.gender,
    date_of_birth: pet.date_of_birth,
    approximate_age: pet.approximate_age,
    weight_value: pet.weight_value != null && pet.weight_value !== '' ? Number(pet.weight_value) : null,
    weight_unit: pet.weight_unit ?? null,
    weight_recorded_at: pet.weight_recorded_at ?? null,
    colour: pet.colour,
    identifying_marks: pet.identifying_marks,
    medical_notes: pet.medical_notes,
    public_medical_notes: pet.public_medical_notes,
    allergies: pet.allergies,
    medication: pet.medication,
    dietary_restrictions: pet.dietary_restrictions ?? null,
    dietary_restrictions_notes: pet.dietary_restrictions_notes ?? null,
    behaviour_notes: pet.behaviour_notes,
    public_handling_instructions: pet.public_handling_instructions,
    missing_pet_instructions: pet.missing_pet_instructions,
    microchip_status: pet.microchip_status ?? null,
    microchip_number: pet.microchip_number,
    sterilisation_status: pet.sterilisation_status,
    public_show_phone: pet.public_show_phone,
    public_show_whatsapp: pet.public_show_whatsapp,
    public_show_gender: pet.public_show_gender,
    public_show_breed: pet.public_show_breed,
    public_show_medical: pet.public_show_medical,
  }
}
