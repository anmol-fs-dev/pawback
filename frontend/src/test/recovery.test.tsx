import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { FoundReportPage } from '@/pages/public/FoundReportPage'
import { qrApi } from '@/features/qr/qrApi'
import { recoveryApi } from '@/features/recovery/recoveryApi'

function renderFoundPage(token = 'tok123456789012345678') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/p/${token}/found`]}>
        <Routes>
          <Route path="/p/:token/found" element={<FoundReportPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Phase 4 FoundReportPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(qrApi, 'lookupPublic').mockResolvedValue({
      state: 'OK',
      message: 'Loaded',
      pet: {
        name: 'Buddy',
        species: 'DOG',
        breed: 'Indie',
        gender: 'MALE',
        approximate_age: '3 years',
        colour: 'Tan',
        identifying_marks: null,
        photo_url: null,
        public_medical_notes: null,
        public_handling_instructions: null,
        missing_pet_instructions: null,
        status: 'MISSING',
        show_call_button: false,
        show_whatsapp_button: false,
        owner_phone: null,
        whatsapp_url: null,
        public_contacts: [],
      },
    })
  })

  it('submits found report without requiring account or GPS', async () => {
    const user = userEvent.setup()
    const submitSpy = vi.spyOn(recoveryApi, 'submitFoundReport').mockResolvedValue({
      report_id: '00000000-0000-0000-0000-000000000001',
      status: 'NEW',
      message: 'Thank you for helping Buddy.',
    })

    renderFoundPage()
    expect(await screen.findByText(/I Found Buddy/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Your name/i), 'Ananya Sen')
    await user.type(screen.getByLabelText(/Mobile number/i), '9876543210')
    await user.type(screen.getByLabelText(/Message for the owner/i), 'He is safe at my gate.')
    await user.click(screen.getByRole('button', { name: /Send Found-Pet Report/i }))

    expect(await screen.findByText(/Report Submitted/i)).toBeInTheDocument()
    expect(submitSpy).toHaveBeenCalledWith(
      'tok123456789012345678',
      expect.objectContaining({
        finder_name: 'Ananya Sen',
        finder_phone: '9876543210',
        location_consent: false,
        latitude: null,
        longitude: null,
      }),
    )
  })
})
