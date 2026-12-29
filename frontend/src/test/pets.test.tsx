import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AddPetPage } from '@/pages/dashboard/AddPetPage'
import { PetDetailPage } from '@/pages/dashboard/PetDetailPage'
import { PetStatusBadge } from '@/features/pets/PetStatusBadge'

const mockCreatePet = vi.fn()
const mockGetPet = vi.fn()
const mockListEvents = vi.fn()
const mockUpdateProfile = vi.fn()

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'u-1',
      full_name: 'Aarav Nair',
      email: 'aarav@example.com',
      phone: '+919876543210',
      role: 'OWNER',
      email_verified: true,
      phone_verified: false,
      is_active: true,
      profile_photo_url: null,
      city: 'Indore',
      state: 'Madhya Pradesh',
      preferred_language: 'en',
      preferred_contact_method: 'EMAIL',
      notify_health_reminders: true,
      notify_recovery_alerts: true,
      marketing_opt_in: false,
      emergency_contact_method: 'WHATSAPP',
      pet_count: 1,
      created_at: '',
      updated_at: '',
      last_login_at: null,
    },
    setUser: vi.fn(),
    logout: vi.fn(),
  }),
}))

vi.mock('@/features/auth/authApi', () => ({
  authApi: {
    updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
  },
}))

vi.mock('@/features/pets/petsApi', () => ({
  petsApi: {
    create: (...args: unknown[]) => mockCreatePet(...args),
    get: (...args: unknown[]) => mockGetPet(...args),
    uploadPhoto: vi.fn(),
    update: vi.fn(),
    archive: vi.fn(),
  },
}))

vi.mock('@/features/health/healthApi', () => ({
  healthApi: {
    listEvents: (...args: unknown[]) => mockListEvents(...args),
    createEvent: vi.fn(),
    archiveEvent: vi.fn(),
  },
}))

function renderWithQuery(ui: React.ReactElement, path = '/dashboard/pets/new') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Pet Profile & Onboarding UI tests', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCreatePet.mockResolvedValue({ id: 'pet-new', name: 'Thumper', species: 'RABBIT' })
    mockUpdateProfile.mockResolvedValue({ id: 'u-1', full_name: 'Aarav Nair' })
    mockListEvents.mockImplementation((_petId: string, category?: string) => {
      if (category === 'CONDITION') {
        return Promise.resolve([
          {
            id: 'ev-2',
            pet_id: 'pet-1',
            event_category: 'CONDITION',
            title: 'Mild arthritis',
            summary: null,
            event_date: '2026-12-02',
            severity_or_status: null,
            veterinarian_name: null,
            clinic_name: null,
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
      }
      return Promise.resolve([
        {
          id: 'ev-1',
          pet_id: 'pet-1',
          event_category: 'ALLERGY',
          title: 'Chicken',
          summary: null,
          event_date: '2026-12-01',
          severity_or_status: null,
          veterinarian_name: null,
          clinic_name: null,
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
    })
    mockGetPet.mockResolvedValue({
      id: 'pet-1',
      pet_code: 'PBID-TEST-0001',
      owner_id: 'u-1',
      name: 'Bruno',
      species: 'DOG',
      breed: 'Indie',
      gender: 'MALE',
      date_of_birth: null,
      approximate_age: '2 years',
      weight_value: 14.5,
      weight_unit: 'KG',
      weight_recorded_at: '2026-12-20',
      colour: 'Golden',
      identifying_marks: 'White tip on tail',
      photo_url: null,
      medical_notes: null,
      public_medical_notes: null,
      allergies: null,
      medication: null,
      dietary_restrictions: ['GRAIN_FREE', 'NO_CHICKEN'],
      dietary_restrictions_notes: 'Avoid spicy treats',
      behaviour_notes: null,
      public_handling_instructions: null,
      missing_pet_instructions: null,
      microchip_status: 'NO',
      microchip_number: null,
      sterilisation_status: 'STERILISED',
      public_show_phone: false,
      public_show_whatsapp: false,
      public_show_gender: true,
      public_show_breed: true,
      public_show_medical: true,
      status: 'ACTIVE',
      archived_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
      emergency_contacts: [],
    })
  })

  it('renders pet status badges accurately', () => {
    render(
      <div>
        <PetStatusBadge status="ACTIVE" />
        <PetStatusBadge status="MISSING" />
        <PetStatusBadge status="RECOVERED" />
        <PetStatusBadge status="ARCHIVED" />
      </div>,
    )
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Missing')).toBeInTheDocument()
    expect(screen.getByText('Recovered')).toBeInTheDocument()
    expect(screen.getByText('Archived')).toBeInTheDocument()
  })

  it('allows creating a pet with only mandatory fields (name + pet type) and skipping photo/steps', async () => {
    const user = userEvent.setup()
    renderWithQuery(
      <Routes>
        <Route path="/dashboard/pets/new" element={<AddPetPage />} />
        <Route path="/dashboard/pets/:id" element={<div>Created Pet Page</div>} />
      </Routes>,
    )

    // Mandatory validation when name is missing
    await user.click(screen.getByRole('button', { name: /Continue/i }))
    expect(await screen.findByText(/enter your pet/i)).toBeInTheDocument()

    // Enter only name + Rabbit species and skip straight to save (no photo required)
    await user.type(screen.getByLabelText(/Pet name/i), 'Thumper')
    await user.selectOptions(screen.getByLabelText(/Pet type/i), 'RABBIT')
    await user.click(screen.getByRole('button', { name: /Skip & Save Pet Profile/i }))

    expect(mockCreatePet).toHaveBeenCalledTimes(1)
    expect(mockCreatePet).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Thumper', species: 'RABBIT' }),
    )
    expect(await screen.findByText('Created Pet Page')).toBeInTheDocument()
  })

  it('displays weight, microchip status, estimated age, dietary restrictions, and owner-reported allergies on PetDetailPage', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/dashboard/pets/:id" element={<PetDetailPage />} />
      </Routes>,
      '/dashboard/pets/pet-1',
    )

    expect(await screen.findByText('Bruno')).toBeInTheDocument()
    expect(screen.getByText(/14\.5 kg/i)).toBeInTheDocument()
    expect(screen.getByText(/estimated/i)).toBeInTheDocument()
    expect(screen.getByText('Grain-free')).toBeInTheDocument()
    expect(screen.getByText('No chicken')).toBeInTheDocument()
    expect(await screen.findByText('Chicken')).toBeInTheDocument()
    expect(await screen.findByText('Mild arthritis')).toBeInTheDocument()
    expect(screen.getByText('White tip on tail')).toBeInTheDocument()
  })
})
