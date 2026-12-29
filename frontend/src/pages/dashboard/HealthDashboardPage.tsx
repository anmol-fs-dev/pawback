import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardList,
  Download,
  FileLock2,
  HeartPulse,
  Pill,
  Syringe,
  Trash2,
  Upload,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { healthApi } from '@/features/health/healthApi'
import { petsApi } from '@/features/pets/petsApi'
import { ApiError } from '@/types/auth'
import type {
  MedicalDocumentCategory,
  MedicalEventCategory,
  VaccineCategory,
} from '@/types/health'

const DOC_CATEGORIES: { value: MedicalDocumentCategory; label: string }[] = [
  { value: 'VACCINATION_CERT', label: 'Vaccination Certificate' },
  { value: 'DEWORMING_RECORD', label: 'Deworming Record' },
  { value: 'PRESCRIPTION', label: 'Prescription' },
  { value: 'DIAGNOSTIC_REPORT', label: 'Diagnostic Report' },
  { value: 'BLOOD_TEST', label: 'Blood Test' },
  { value: 'IMAGING', label: 'Imaging / X-Ray' },
  { value: 'SURGERY_RECORD', label: 'Surgery Record' },
  { value: 'CONSULTATION_NOTE', label: 'Consultation Note' },
  { value: 'OTHER', label: 'Other' },
]

const EVENT_CATEGORIES: { value: MedicalEventCategory; label: string }[] = [
  { value: 'MEDICAL_HISTORY', label: 'Medical History' },
  { value: 'ALLERGY', label: 'Allergy' },
  { value: 'CONDITION', label: 'Condition' },
  { value: 'SURGERY', label: 'Surgery' },
  { value: 'PRESCRIPTION', label: 'Prescription' },
  { value: 'DIAGNOSTIC_REPORT', label: 'Diagnostic Report' },
  { value: 'BLOOD_TEST', label: 'Blood Test' },
  { value: 'IMAGING', label: 'Imaging / X-Ray' },
  { value: 'CONSULTATION_NOTE', label: 'Consultation Note' },
  { value: 'MEDICATION', label: 'Medication' },
]

const MAX_DOC_BYTES = 10 * 1024 * 1024

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatMimeShort(mime: string): string {
  if (mime === 'application/pdf') return 'PDF'
  if (mime === 'image/jpeg') return 'JPG'
  if (mime === 'image/png') return 'PNG'
  return 'FILE'
}

export function HealthDashboardPage() {
  const { petId: routePetId } = useParams<{ petId?: string }>()
  const qc = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const { data: pets, isLoading: petsLoading } = useQuery({
    queryKey: ['pets', 'health-hub'],
    queryFn: () => petsApi.list({ include_archived: false }),
  })

  const [selectedPetId, setSelectedPetId] = useState(routePetId ?? '')
  const [tab, setTab] = useState<
    'overview' | 'vaccinations' | 'deworming' | 'records' | 'documents'
  >('overview')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Vaccination form state
  const [vaxName, setVaxName] = useState('')
  const [vaxCat, setVaxCat] = useState<VaccineCategory>('CORE')
  const [vaxDate, setVaxDate] = useState('')
  const [vaxNextDue, setVaxNextDue] = useState('')
  const [vaxClinic, setVaxClinic] = useState('')
  const [vaxVet, setVaxVet] = useState('')
  const [vaxBatch, setVaxBatch] = useState('')

  // Deworming form state
  const [dewProduct, setDewProduct] = useState('')
  const [dewDate, setDewDate] = useState('')
  const [dewDosage, setDewDosage] = useState('')
  const [dewNextDue, setDewNextDue] = useState('')
  const [dewClinic, setDewClinic] = useState('')

  // Medical event form & filter state
  const [eventFilter, setEventFilter] = useState<MedicalEventCategory | ''>('')
  const [evCat, setEvCat] = useState<MedicalEventCategory>('MEDICAL_HISTORY')
  const [evTitle, setEvTitle] = useState('')
  const [evDate, setEvDate] = useState('')
  const [evSeverity, setEvSeverity] = useState('')
  const [evClinic, setEvClinic] = useState('')
  const [evVet, setEvVet] = useState('')
  const [evMed, setEvMed] = useState('')
  const [evDosage, setEvDosage] = useState('')
  const [evSummary, setEvSummary] = useState('')

  // Document upload & filter state
  const [docFilter, setDocFilter] = useState<MedicalDocumentCategory | ''>('')
  const [docFile, setDocFile] = useState<File | null>(null)
  const [docCat, setDocCat] = useState<MedicalDocumentCategory>('VACCINATION_CERT')
  const [docTitle, setDocTitle] = useState('')
  const [docDate, setDocDate] = useState('')
  const [docNotes, setDocNotes] = useState('')
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null)

  useEffect(() => {
    if (routePetId) {
      setSelectedPetId(routePetId)
    } else if (pets && pets.length > 0 && !selectedPetId) {
      setSelectedPetId(pets[0].id)
    }
  }, [routePetId, pets, selectedPetId])

  const activePetId = selectedPetId

  const {
    data: overview,
    isLoading: ovLoading,
    isError: ovError,
    refetch: refetchOv,
  } = useQuery({
    queryKey: ['health-overview', activePetId],
    queryFn: () => healthApi.getHealthOverview(activePetId),
    enabled: Boolean(activePetId),
  })

  const { data: vaccinations } = useQuery({
    queryKey: ['vaccinations', activePetId],
    queryFn: () => healthApi.listVaccinations(activePetId),
    enabled: Boolean(activePetId) && tab === 'vaccinations',
  })

  const { data: dewormings } = useQuery({
    queryKey: ['deworming', activePetId],
    queryFn: () => healthApi.listDeworming(activePetId),
    enabled: Boolean(activePetId) && tab === 'deworming',
  })

  const { data: medicalEvents } = useQuery({
    queryKey: ['medical-events', activePetId, eventFilter],
    queryFn: () => healthApi.listEvents(activePetId, eventFilter || undefined),
    enabled: Boolean(activePetId) && tab === 'records',
  })

  const { data: medicalDocs } = useQuery({
    queryKey: ['medical-documents', activePetId, docFilter],
    queryFn: () => healthApi.listDocuments(activePetId, docFilter || undefined),
    enabled: Boolean(activePetId) && tab === 'documents',
  })

  const refreshHealth = () => {
    qc.invalidateQueries({ queryKey: ['health-overview', activePetId] })
    qc.invalidateQueries({ queryKey: ['vaccinations', activePetId] })
    qc.invalidateQueries({ queryKey: ['deworming', activePetId] })
    qc.invalidateQueries({ queryKey: ['medical-events', activePetId] })
    qc.invalidateQueries({ queryKey: ['medical-documents', activePetId] })
  }

  const addVax = useMutation({
    mutationFn: () =>
      healthApi.createVaccination(activePetId, {
        vaccine_name: vaxName.trim(),
        vaccine_category: vaxCat,
        administered_date: vaxDate,
        next_due_date: vaxNextDue || null,
        clinic_name: vaxClinic.trim() || undefined,
        veterinarian_name: vaxVet.trim() || undefined,
        batch_lot_number: vaxBatch.trim() || undefined,
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback('Vaccination record saved (marked owner-reported & unverified).')
      setVaxName('')
      setVaxDate('')
      setVaxNextDue('')
      setVaxClinic('')
      setVaxVet('')
      setVaxBatch('')
      refreshHealth()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save record.'),
  })

  const addDew = useMutation({
    mutationFn: () =>
      healthApi.createDeworming(activePetId, {
        product_name: dewProduct.trim(),
        administered_date: dewDate,
        dosage_info: dewDosage.trim() || undefined,
        next_due_date: dewNextDue || null,
        clinic_name: dewClinic.trim() || undefined,
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback('Deworming record saved (marked owner-reported & unverified).')
      setDewProduct('')
      setDewDate('')
      setDewDosage('')
      setDewNextDue('')
      setDewClinic('')
      refreshHealth()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save record.'),
  })

  const addEvent = useMutation({
    mutationFn: () =>
      healthApi.createEvent(activePetId, {
        event_category: evCat,
        title: evTitle.trim(),
        event_date: evDate,
        severity_or_status: evSeverity.trim() || undefined,
        clinic_name: evClinic.trim() || undefined,
        veterinarian_name: evVet.trim() || undefined,
        medication_name: evMed.trim() || undefined,
        dosage_notes: evDosage.trim() || undefined,
        summary: evSummary.trim() || undefined,
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback('Medical record saved (marked owner-reported & unverified).')
      setEvTitle('')
      setEvDate('')
      setEvSeverity('')
      setEvClinic('')
      setEvVet('')
      setEvMed('')
      setEvDosage('')
      setEvSummary('')
      refreshHealth()
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save medical record.'),
  })

  const uploadDoc = useMutation({
    mutationFn: () => {
      if (!docFile) throw new Error('Please choose a PDF, JPG, or PNG file.')
      return healthApi.uploadDocument(activePetId, {
        file: docFile,
        category: docCat,
        title: docTitle.trim(),
        event_date: docDate || undefined,
        notes: docNotes.trim() || undefined,
      })
    },
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback(
        'Document uploaded securely to private storage (marked owner-reported & unverified).',
      )
      setDocFile(null)
      setDocTitle('')
      setDocDate('')
      setDocNotes('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      refreshHealth()
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to upload document.'),
  })

  const handleOpenDocument = async (docId: string, fallbackName: string) => {
    setErrorMsg(null)
    setDownloadingDocId(docId)
    try {
      const access = await healthApi.getDocumentAccessUrl(activePetId, docId)
      if (!access.uses_authenticated_proxy && access.access_url) {
        window.open(access.access_url, '_blank', 'noopener,noreferrer')
        return
      }
      const blob = await healthApi.downloadDocumentBlob(activePetId, docId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = access.original_filename || fallbackName
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to open document securely.')
    } finally {
      setDownloadingDocId(null)
    }
  }

  const completeReminder = useMutation({
    mutationFn: (id: string) => healthApi.updateReminder(id, { status: 'COMPLETED' }),
    onSuccess: refreshHealth,
  })

  const dismissReminder = useMutation({
    mutationFn: (id: string) => healthApi.updateReminder(id, { status: 'DISMISSED' }),
    onSuccess: refreshHealth,
  })

  if (petsLoading) return <LoadingState label="Loading Pawback Health…" />
  if (!pets || pets.length === 0) {
    return (
      <EmptyState
        title="Add your first pet to start Pawback Health"
        description="Vaccinations, deworming, medical records and reminders are free and stay permanently linked to your pet's Pawback Pet ID."
        action={
          <Link to="/dashboard/pets/new">
            <Button>Add a Pet</Button>
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#164E41]">
            Pawback Health • Free Core Utility
          </p>
          <h1 className="font-editorial text-3xl uppercase text-[#171717] sm:text-4xl">
            Health &amp; Medical Records
          </h1>
          {overview && (
            <p className="mt-1 font-mono text-xs text-[#524E45]">
              Permanent Pet ID: <strong>{overview.pet_code}</strong> • Private to authorised
              owners &amp; caregivers
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="health-pet-select" className="sr-only">
            Select pet
          </Label>
          <select
            id="health-pet-select"
            className="flex h-11 rounded-xl border-2 border-[#171717] bg-white px-3.5 text-sm font-bold"
            value={activePetId}
            onChange={(e) => setSelectedPetId(e.target.value)}
          >
            {pets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.species})
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Overview & Timeline', icon: HeartPulse },
            { id: 'vaccinations', label: 'Vaccinations', icon: Syringe },
            { id: 'deworming', label: 'Deworming', icon: Pill },
            { id: 'records', label: 'Medical Records', icon: ClipboardList },
            { id: 'documents', label: 'Documents', icon: FileLock2 },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-full border-2 px-4 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer ${
              tab === id
                ? 'border-[#171717] bg-[#164E41] text-[#F3EBD8] shadow-[2px_2px_0_0_#171717]'
                : 'border-[#171717]/30 bg-white text-[#171717] hover:border-[#171717]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {ovLoading ? (
        <LoadingState label="Loading health summary…" />
      ) : ovError || !overview ? (
        <ErrorState message="Could not load pet health overview." onRetry={() => refetchOv()} />
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-6">
              {overview.overdue_reminders.length > 0 && (
                <Card className="border-2 border-[#C91C18] bg-[#FCE5E4] p-5 space-y-3">
                  <div className="flex items-center gap-2 font-extrabold text-[#C91C18]">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                    Overdue Reminders ({overview.overdue_reminders.length})
                  </div>
                  {overview.overdue_reminders.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#171717]">{r.title}</p>
                        <p className="text-[#C91C18]">Due {r.due_date}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => completeReminder.mutate(r.id)}>
                          Mark Done
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => dismissReminder.mutate(r.id)}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  ))}
                </Card>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <Card className="p-5 space-y-3">
                  <div className="flex items-center gap-2 font-bold text-[#164E41]">
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    Upcoming Reminders
                  </div>
                  {overview.upcoming_reminders.length === 0 ? (
                    <p className="text-xs text-[#524E45]">
                      No upcoming reminders yet. Add a vet-provided next due date on a vaccination
                      or deworming record.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {overview.upcoming_reminders.map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[#F3EBD8] px-3 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#171717]">{r.title}</p>
                            <p className="text-[#524E45]">Due {r.due_date}</p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => completeReminder.mutate(r.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Done
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card className="p-5 space-y-3">
                  <h2 className="font-bold text-[#171717]">Recent Healthcare Timeline</h2>
                  {overview.recent_timeline.length === 0 ? (
                    <p className="text-xs text-[#524E45]">
                      No vaccinations, deworming, medical records, or documents logged yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {overview.recent_timeline.map((ev) => (
                        <li
                          key={ev.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/15 bg-white px-3 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-bold text-[#171717]">{ev.title}</p>
                            <p className="text-[#524E45]">
                              {ev.category} • {ev.subtitle}
                            </p>
                            <div className="mt-1 flex gap-1">
                              <Badge variant="neutral">{ev.record_source}</Badge>
                              <Badge
                                variant={
                                  ev.verification_status === 'VET_VERIFIED' ? 'success' : 'warning'
                                }
                              >
                                {ev.verification_status}
                              </Badge>
                            </div>
                          </div>
                          <span className="font-mono text-[#524E45]">{ev.event_date}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </div>
          )}

          {tab === 'vaccinations' && (
            <div className="space-y-5">
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-[#171717]">Add Vaccination Record</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (vaxName.trim() && vaxDate) addVax.mutate()
                  }}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="vax-name">Vaccine Name *</Label>
                    <Input
                      id="vax-name"
                      required
                      placeholder="e.g. Rabies Booster"
                      value={vaxName}
                      onChange={(e) => setVaxName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vax-cat">Category</Label>
                    <select
                      id="vax-cat"
                      className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
                      value={vaxCat}
                      onChange={(e) => setVaxCat(e.target.value as VaccineCategory)}
                    >
                      <option value="CORE">Core</option>
                      <option value="NON_CORE">Non-Core</option>
                      <option value="BOOSTER">Booster</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vax-date">Administered Date *</Label>
                    <Input
                      id="vax-date"
                      type="date"
                      required
                      value={vaxDate}
                      onChange={(e) => setVaxDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vax-due">Next Due Date (vet-instructed)</Label>
                    <Input
                      id="vax-due"
                      type="date"
                      value={vaxNextDue}
                      onChange={(e) => setVaxNextDue(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vax-clinic">Clinic Name</Label>
                    <Input
                      id="vax-clinic"
                      value={vaxClinic}
                      onChange={(e) => setVaxClinic(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vax-vet">Veterinarian</Label>
                    <Input
                      id="vax-vet"
                      value={vaxVet}
                      onChange={(e) => setVaxVet(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="vax-batch">Batch / Lot Number</Label>
                    <Input
                      id="vax-batch"
                      value={vaxBatch}
                      onChange={(e) => setVaxBatch(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" isLoading={addVax.isPending}>
                      Save Vaccination
                    </Button>
                  </div>
                </form>
              </Card>

              <div className="space-y-3">
                {(vaccinations ?? []).map((v) => (
                  <Card key={v.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-extrabold text-[#171717]">{v.vaccine_name}</p>
                      <p className="text-[#524E45]">
                        Given {v.administered_date}
                        {v.next_due_date ? ` • Next due ${v.next_due_date}` : ''}
                        {v.clinic_name ? ` • ${v.clinic_name}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="neutral">{v.vaccine_category}</Badge>
                        <Badge variant="neutral">{v.record_source}</Badge>
                        <Badge
                          variant={v.verification_status === 'VET_VERIFIED' ? 'success' : 'warning'}
                        >
                          {v.verification_status}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#C91C18]"
                      onClick={() =>
                        healthApi.archiveVaccination(activePetId, v.id).then(refreshHealth)
                      }
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Archive
                    </Button>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {tab === 'deworming' && (
            <div className="space-y-5">
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-[#171717]">Add Deworming Record</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (dewProduct.trim() && dewDate) addDew.mutate()
                  }}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="dew-name">Product / Medication *</Label>
                    <Input
                      id="dew-name"
                      required
                      value={dewProduct}
                      onChange={(e) => setDewProduct(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dew-date">Administered Date *</Label>
                    <Input
                      id="dew-date"
                      type="date"
                      required
                      value={dewDate}
                      onChange={(e) => setDewDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dew-dose">Dosage (as instructed)</Label>
                    <Input
                      id="dew-dose"
                      value={dewDosage}
                      onChange={(e) => setDewDosage(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dew-due">Next Due Date (vet-instructed)</Label>
                    <Input
                      id="dew-due"
                      type="date"
                      value={dewNextDue}
                      onChange={(e) => setDewNextDue(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="dew-clinic">Clinic Name</Label>
                    <Input
                      id="dew-clinic"
                      value={dewClinic}
                      onChange={(e) => setDewClinic(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" isLoading={addDew.isPending}>
                      Save Deworming
                    </Button>
                  </div>
                </form>
              </Card>

              <div className="space-y-3">
                {(dewormings ?? []).map((d) => (
                  <Card key={d.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-extrabold text-[#171717]">{d.product_name}</p>
                      <p className="text-[#524E45]">
                        Given {d.administered_date}
                        {d.dosage_info ? ` • ${d.dosage_info}` : ''}
                        {d.next_due_date ? ` • Next due ${d.next_due_date}` : ''}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="neutral">{d.record_source}</Badge>
                        <Badge
                          variant={d.verification_status === 'VET_VERIFIED' ? 'success' : 'warning'}
                        >
                          {d.verification_status}
                        </Badge>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#C91C18]"
                      onClick={() =>
                        healthApi.archiveDeworming(activePetId, d.id).then(refreshHealth)
                      }
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Archive
                    </Button>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {tab === 'records' && (
            <div className="space-y-5">
              <Card className="p-5 space-y-4">
                <div>
                  <h2 className="font-bold text-[#171717]">Add Medical Record</h2>
                  <p className="text-xs text-[#524E45]">
                    Log allergies, conditions, surgeries, prescriptions, diagnostics, blood tests,
                    imaging, or consultation notes. Never shown on public QR pages.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (evTitle.trim().length >= 2 && evDate) addEvent.mutate()
                  }}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="ev-cat">Record Type *</Label>
                    <select
                      id="ev-cat"
                      className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
                      value={evCat}
                      onChange={(e) => setEvCat(e.target.value as MedicalEventCategory)}
                    >
                      {EVENT_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-title">Title *</Label>
                    <Input
                      id="ev-title"
                      required
                      placeholder="e.g. Chicken Allergy, CBC Blood Panel"
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-date">Event Date *</Label>
                    <Input
                      id="ev-date"
                      type="date"
                      required
                      value={evDate}
                      onChange={(e) => setEvDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-severity">Severity / Status</Label>
                    <Input
                      id="ev-severity"
                      placeholder="e.g. Mild, Resolved, Ongoing"
                      value={evSeverity}
                      onChange={(e) => setEvSeverity(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-clinic">Clinic Name</Label>
                    <Input
                      id="ev-clinic"
                      value={evClinic}
                      onChange={(e) => setEvClinic(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-vet">Veterinarian</Label>
                    <Input
                      id="ev-vet"
                      value={evVet}
                      onChange={(e) => setEvVet(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-med">Medication (if applicable)</Label>
                    <Input
                      id="ev-med"
                      value={evMed}
                      onChange={(e) => setEvMed(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-dosage">Vet-Instructed Dosage Notes</Label>
                    <Input
                      id="ev-dosage"
                      value={evDosage}
                      onChange={(e) => setEvDosage(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                    <Label htmlFor="ev-summary">Summary / Notes</Label>
                    <textarea
                      id="ev-summary"
                      rows={2}
                      maxLength={2000}
                      placeholder="Notes from your veterinarian or observation…"
                      className="flex w-full rounded-xl border border-[#171717]/40 bg-white px-3 py-2 text-sm"
                      value={evSummary}
                      onChange={(e) => setEvSummary(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" isLoading={addEvent.isPending}>
                      Save Medical Record
                    </Button>
                  </div>
                </form>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#171717]">
                  Saved Records ({(medicalEvents ?? []).length})
                </h3>
                <select
                  aria-label="Filter medical records by category"
                  className="flex h-10 rounded-xl border border-[#171717]/40 bg-white px-3 text-xs font-bold"
                  value={eventFilter}
                  onChange={(e) => setEventFilter(e.target.value as MedicalEventCategory | '')}
                >
                  <option value="">All Categories</option>
                  {EVENT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {(medicalEvents ?? []).length === 0 ? (
                <Card className="p-5 text-xs text-[#524E45]">
                  No structured medical records logged for this filter yet.
                </Card>
              ) : (
                <div className="space-y-3">
                  {(medicalEvents ?? []).map((ev) => (
                    <Card
                      key={ev.id}
                      className="flex flex-wrap items-start justify-between gap-3 p-4"
                    >
                      <div className="space-y-1 text-xs">
                        <p className="text-sm font-extrabold text-[#171717]">{ev.title}</p>
                        <p className="text-[#524E45]">
                          {ev.event_date}
                          {ev.severity_or_status ? ` • ${ev.severity_or_status}` : ''}
                          {ev.clinic_name ? ` • ${ev.clinic_name}` : ''}
                          {ev.veterinarian_name ? ` • ${ev.veterinarian_name}` : ''}
                        </p>
                        {ev.medication_name && (
                          <p className="text-[#171717]">
                            Medication: <strong>{ev.medication_name}</strong>
                            {ev.dosage_notes ? ` (${ev.dosage_notes})` : ''}
                          </p>
                        )}
                        {ev.summary && <p className="text-[#524E45]">{ev.summary}</p>}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <Badge variant="neutral">{ev.event_category}</Badge>
                          <Badge variant="neutral">{ev.record_source}</Badge>
                          <Badge
                            variant={
                              ev.verification_status === 'VET_VERIFIED' ? 'success' : 'warning'
                            }
                          >
                            {ev.verification_status}
                          </Badge>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-[#C91C18]"
                        onClick={() =>
                          healthApi.archiveEvent(activePetId, ev.id).then(refreshHealth)
                        }
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Archive
                      </Button>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'documents' && (
            <div className="space-y-5">
              <div className="flex items-start gap-2.5 rounded-xl border-2 border-[#164E41]/30 bg-[#E6F1ED] px-4 py-3 text-xs text-[#164E41]">
                <FileLock2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Private Vault:</strong> Uploaded PDF, JPG, and PNG files (up to 10 MB) are
                  stored in a private bucket, verified by file signature, served only via short-lived
                  authorised links, and never exposed on public QR pages.
                </span>
              </div>

              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-[#171717]">Upload Private Medical Document</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!docFile) {
                      setErrorMsg('Please select a PDF, JPG, or PNG file to upload.')
                      return
                    }
                    if (docFile.size > MAX_DOC_BYTES) {
                      setErrorMsg('File exceeds the 10 MB maximum size limit.')
                      return
                    }
                    if (docTitle.trim().length >= 2) uploadDoc.mutate()
                  }}
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  <div className="space-y-1">
                    <Label htmlFor="doc-title">Document Title *</Label>
                    <Input
                      id="doc-title"
                      required
                      placeholder="e.g. Rabies Certificate 2026"
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="doc-cat">Category *</Label>
                    <select
                      id="doc-cat"
                      className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
                      value={docCat}
                      onChange={(e) => setDocCat(e.target.value as MedicalDocumentCategory)}
                    >
                      {DOC_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="doc-date">Document / Visit Date</Label>
                    <Input
                      id="doc-date"
                      type="date"
                      value={docDate}
                      onChange={(e) => setDocDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="doc-file">File (PDF, JPG, PNG • max 10 MB) *</Label>
                    <input
                      ref={fileInputRef}
                      id="doc-file"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 py-2 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#164E41] file:px-3 file:py-1 file:text-xs file:font-bold file:text-[#F3EBD8]"
                      onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="doc-notes">Notes</Label>
                    <Input
                      id="doc-notes"
                      placeholder="Optional context"
                      value={docNotes}
                      onChange={(e) => setDocNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex items-end">
                    <Button type="submit" isLoading={uploadDoc.isPending}>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      Upload Document
                    </Button>
                  </div>
                </form>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-[#171717]">
                  Stored Documents ({(medicalDocs ?? []).length})
                </h3>
                <select
                  aria-label="Filter documents by category"
                  className="flex h-10 rounded-xl border border-[#171717]/40 bg-white px-3 text-xs font-bold"
                  value={docFilter}
                  onChange={(e) => setDocFilter(e.target.value as MedicalDocumentCategory | '')}
                >
                  <option value="">All Categories</option>
                  {DOC_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {(medicalDocs ?? []).length === 0 ? (
                <Card className="p-5 text-xs text-[#524E45]">
                  No private documents uploaded for this filter yet.
                </Card>
              ) : (
                <div className="space-y-3">
                  {(medicalDocs ?? []).map((doc) => (
                    <Card
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                    >
                      <div className="space-y-1 text-xs">
                        <p className="text-sm font-extrabold text-[#171717]">{doc.title}</p>
                        <p className="text-[#524E45]">
                          {doc.original_filename} • {formatMimeShort(doc.mime_type)} •{' '}
                          {formatFileSize(doc.file_size_bytes)}
                          {doc.event_date ? ` • Dated ${doc.event_date}` : ''}
                        </p>
                        {doc.notes && <p className="text-[#524E45]">{doc.notes}</p>}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <Badge variant="neutral">{doc.category}</Badge>
                          <Badge variant="neutral">{doc.record_source}</Badge>
                          <Badge
                            variant={
                              doc.verification_status === 'VET_VERIFIED' ? 'success' : 'warning'
                            }
                          >
                            {doc.verification_status}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          isLoading={downloadingDocId === doc.id}
                          onClick={() => handleOpenDocument(doc.id, doc.original_filename)}
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
                          View / Download
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-[#C91C18]"
                          onClick={() =>
                            healthApi.archiveDocument(activePetId, doc.id).then(refreshHealth)
                          }
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Archive
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="rounded-xl border border-[#171717]/15 bg-[#FFFDF7] px-4 py-3 text-[11px] font-medium text-[#524E45]">
            {overview.medical_disclaimer}
          </p>
        </>
      )}
    </div>
  )
}
