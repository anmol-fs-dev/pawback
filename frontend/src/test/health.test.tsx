import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HealthDashboardPage } from '@/pages/dashboard/HealthDashboardPage'
import { PetIdentityPage } from '@/pages/dashboard/PetIdentityPage'

const mockListPets = vi.fn()
const mockGetPet = vi.fn()
const mockGetHealthOverview = vi.fn()
const mockListVaccinations = vi.fn()
const mockListDeworming = vi.fn()
const mockListCaregivers = vi.fn()
const mockListHistory = vi.fn()
const mockListEvents = vi.fn()
const mockListDocuments = vi.fn()
const mockGetDocAccessUrl = vi.fn()

vi.mock('@/features/pets/petsApi', () => ({
  petsApi: {
    list: (...args: unknown[]) => mockListPets(...args),
    get: (...args: unknown[]) => mockGetPet(...args),
  },
}))

vi.mock('@/features/health/healthApi', () => ({
  healthApi: {
    getHealthOverview: (...args: unknown[]) => mockGetHealthOverview(...args),
    listVaccinations: (...args: unknown[]) => mockListVaccinations(...args),
    listDeworming: (...args: unknown[]) => mockListDeworming(...args),
    listCaregivers: (...args: unknown[]) => mockListCaregivers(...args),
    listIdentityHistory: (...args: unknown[]) => mockListHistory(...args),
    listEvents: (...args: unknown[]) => mockListEvents(...args),
    listDocuments: (...args: unknown[]) => mockListDocuments(...args),
    getDocumentAccessUrl: (...args: unknown[]) => mockGetDocAccessUrl(...args),
  },
}))

function renderWithQuery(ui: React.ReactElement, entry: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[entry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Pawback Health — Milestone 1 & 2 UI', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockListPets.mockResolvedValue([
      {
        id: 'pet-1',
        pet_code: 'PBID-AB12-CD34',
        owner_id: 'u-1',
        name: 'Bruno',
        species: 'DOG',
        breed: 'Indie',
        photo_url: null,
        status: 'ACTIVE',
        emergency_contact_count: 1,
        active_qr_count: 1,
        created_at: '',
        updated_at: '',
      },
    ])
    mockGetPet.mockResolvedValue({
      id: 'pet-1',
      pet_code: 'PBID-AB12-CD34',
      owner_id: 'u-1',
      name: 'Bruno',
      species: 'DOG',
      breed: 'Indie',
      status: 'ACTIVE',
      emergency_contacts: [],
    })
    mockGetHealthOverview.mockResolvedValue({
      pet_id: 'pet-1',
      pet_code: 'PBID-AB12-CD34',
      pet_name: 'Bruno',
      health_history_restricted_before: null,
      upcoming_vaccinations: [],
      upcoming_deworming: [],
      upcoming_reminders: [],
      overdue_reminders: [
        {
          id: 'rem-1',
          pet_id: 'pet-1',
          pet_name: 'Bruno',
          pet_code: 'PBID-AB12-CD34',
          reminder_type: 'DEWORMING',
          title: 'Drontal Plus deworming due for Bruno',
          due_date: '2026-12-20',
          status: 'UPCOMING',
          is_overdue: true,
          completed_at: null,
          email_notified_at: null,
          created_at: '',
        },
      ],
      recent_timeline: [
        {
          id: 'vacc:1',
          pet_id: 'pet-1',
          category: 'VACCINATION',
          title: 'Rabies Booster',
          subtitle: 'Indore Vet Care',
          event_date: '2026-12-01',
          record_source: 'OWNER_REPORTED',
          verification_status: 'UNVERIFIED',
          is_overdue: false,
        },
      ],
      medical_disclaimer:
        'Pawback records owner-entered and veterinarian-provided dates for tracking only. It does not prescribe vaccines, medications, dosages, or clinical schedules.',
    })
    mockListVaccinations.mockResolvedValue([])
    mockListDeworming.mockResolvedValue([])
    mockListCaregivers.mockResolvedValue([])
    mockListHistory.mockResolvedValue([
      {
        id: 'ev-1',
        pet_id: 'pet-1',
        pet_code_snapshot: 'PBID-AB12-CD34',
        event_type: 'PET_CREATED',
        actor_user_id: 'u-1',
        actor_name: 'Owner One',
        subject_user_id: null,
        subject_name: null,
        details: {},
        created_at: '2026-12-29T10:00:00Z',
      },
    ])
    mockListEvents.mockResolvedValue([
      {
        id: 'med-1',
        pet_id: 'pet-1',
        event_category: 'ALLERGY',
        title: 'Chicken Sensitivity',
        summary: 'Mild itching noted by vet.',
        event_date: '2026-12-10',
        severity_or_status: 'Mild',
        veterinarian_name: null,
        clinic_name: 'Indore Vet Care',
        medication_name: null,
        dosage_notes: null,
        document_id: null,
        record_source: 'OWNER_REPORTED',
        verification_status: 'UNVERIFIED',
        is_archived: false,
        created_at: '',
        updated_at: '',
      },
    ])
    mockListDocuments.mockResolvedValue([
      {
        id: 'doc-1',
        pet_id: 'pet-1',
        category: 'BLOOD_TEST',
        title: 'Annual Blood Panel',
        notes: 'Routine check',
        event_date: '2026-12-12',
        original_filename: 'blood_panel.pdf',
        mime_type: 'application/pdf',
        file_size_bytes: 20480,
        sha256_checksum: 'abc123',
        related_event_id: null,
        record_source: 'OWNER_REPORTED',
        verification_status: 'UNVERIFIED',
        is_archived: false,
        created_at: '',
      },
    ])
  })

  it('renders HealthDashboardPage with Pet ID, overdue reminder, provenance badges, and disclaimer', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/dashboard/health" element={<HealthDashboardPage />} />
      </Routes>,
      '/dashboard/health',
    )

    expect(await screen.findByText(/PBID-AB12-CD34/)).toBeInTheDocument()
    expect(screen.getByText(/Overdue Reminders \(1\)/i)).toBeInTheDocument()
    expect(screen.getByText('Rabies Booster')).toBeInTheDocument()
    expect(screen.getByText('OWNER_REPORTED')).toBeInTheDocument()
    expect(screen.getByText('UNVERIFIED')).toBeInTheDocument()
    expect(screen.getByText(/does not prescribe vaccines/i)).toBeInTheDocument()
  })

  it('renders PetIdentityPage with immutable Pet ID, caregiver form, and opt-in health transfer toggle', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/dashboard/pets/:petId/identity" element={<PetIdentityPage />} />
      </Routes>,
      '/dashboard/pets/pet-1/identity',
    )

    expect(await screen.findByText('PBID-AB12-CD34')).toBeInTheDocument()
    expect(screen.getByText(/Authorised Caregivers/i)).toBeInTheDocument()
    const optIn = screen.getByLabelText(/Explicitly include prior private healthcare history/i)
    expect(optIn).not.toBeChecked()
    expect(screen.getByText(/PET CREATED/i)).toBeInTheDocument()
  })

  it('switches to Medical Records and Documents tabs and renders private records with provenance', async () => {
    const user = userEvent.setup()
    renderWithQuery(
      <Routes>
        <Route path="/dashboard/health" element={<HealthDashboardPage />} />
      </Routes>,
      '/dashboard/health',
    )

    expect(await screen.findByText(/PBID-AB12-CD34/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Medical Records/i }))
    expect(await screen.findByText('Chicken Sensitivity')).toBeInTheDocument()
    expect(screen.getByText('ALLERGY')).toBeInTheDocument()
    expect(screen.getByText('OWNER_REPORTED')).toBeInTheDocument()
    expect(screen.getByText('UNVERIFIED')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Documents/i }))
    expect(await screen.findByText(/Private Vault:/i)).toBeInTheDocument()
    expect(await screen.findByText('Annual Blood Panel')).toBeInTheDocument()
    expect(screen.getByText(/blood_panel\.pdf/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /View \/ Download/i })).toBeInTheDocument()
  })
})
