import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PublicPetPage } from '@/pages/public/PublicPetPage'
import { qrApi } from '@/features/qr/qrApi'
import { recoveryApi } from '@/features/recovery/recoveryApi'

function renderPublicPage(token = 'testToken123456789012') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/p/${token}`]}>
        <Routes>
          <Route path="/p/:token" element={<PublicPetPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Phase 3 PublicPetPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(recoveryApi, 'recordScan').mockResolvedValue()
  })

  it('shows safe inactive notice for revoked tags', async () => {
    vi.spyOn(qrApi, 'lookupPublic').mockResolvedValue({
      state: 'INACTIVE_TAG',
      message: 'This QR tag is inactive or has been revoked.',
      pet: null,
    })
    renderPublicPage()
    expect(await screen.findByText(/QR Tag Inactive/i)).toBeInTheDocument()
    expect(screen.getByText(/inactive or has been revoked/i)).toBeInTheDocument()
  })

  it('displays missing banner and opt-in contact actions', async () => {
    vi.spyOn(qrApi, 'lookupPublic').mockResolvedValue({
      state: 'OK',
      message: 'Loaded',
      pet: {
        name: 'Bruno',
        species: 'DOG',
        breed: 'Indie',
        gender: 'MALE',
        approximate_age: '2 years',
        colour: 'Brown',
        identifying_marks: null,
        photo_url: null,
        public_medical_notes: 'Allergic to chicken',
        public_handling_instructions: 'Approach calmly',
        missing_pet_instructions: 'Please call right away.',
        status: 'MISSING',
        show_call_button: true,
        show_whatsapp_button: true,
        owner_phone: '+919876543210',
        whatsapp_url: 'https://wa.me/919876543210?text=Hello',
        public_contacts: [],
      },
    })
    renderPublicPage()
    expect(await screen.findByText('Bruno')).toBeInTheDocument()
    expect(screen.getByText(/Missing Pet — Please Help/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /CALL OWNER/i })).toHaveAttribute(
      'href',
      'tel:+919876543210',
    )
    expect(screen.getByRole('link', { name: /WHATSAPP OWNER/i })).toBeInTheDocument()
  })
})
