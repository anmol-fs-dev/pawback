import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ActivateTagPage } from '@/pages/public/ActivateTagPage'
import { CustomizeTagPage } from '@/pages/public/CustomizeTagPage'
import { PublicPetPage } from '@/pages/public/PublicPetPage'

const mockLookupPublic = vi.fn()
const mockVerifyClaimCode = vi.fn()
const mockClaimTag = vi.fn()
const mockGetDesign = vi.fn()

vi.mock('@/features/qr/qrApi', () => ({
  qrApi: {
    lookupPublic: (...args: unknown[]) => mockLookupPublic(...args),
    listForPet: vi.fn().mockResolvedValue([]),
  },
}))

vi.mock('@/features/activation/activationApi', () => ({
  activationApi: {
    verifyClaimCode: (...args: unknown[]) => mockVerifyClaimCode(...args),
    claimTag: (...args: unknown[]) => mockClaimTag(...args),
  },
}))

vi.mock('@/features/studio/studioApi', () => ({
  studioApi: {
    getDesign: (...args: unknown[]) => mockGetDesign(...args),
  },
}))

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
    isLoading: false,
  }),
}))

function renderWithQuery(ui: React.ReactElement, initialEntry: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Pre-minted tag activation & setup modes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
  })

  it('renders unclaimed activation landing on PublicPetPage', async () => {
    mockLookupPublic.mockResolvedValue({
      state: 'UNCLAIMED_TAG',
      serial_number: 'PB-ABCD123456',
      message: 'Your Pawback tag is ready to activate.',
      pet: null,
    })

    renderWithQuery(
      <Routes>
        <Route path="/p/:token" element={<PublicPetPage />} />
      </Routes>,
      '/p/tok-unclaimed-123',
    )

    expect(await screen.findByText(/Your Pawback tag is ready\./i)).toBeInTheDocument()
    expect(screen.getByText(/PB-ABCD123456/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Activate My Tag/i })).toHaveAttribute(
      'href',
      '/activate/tok-unclaimed-123',
    )
  })

  it('verifies claim code without persisting raw claim code in storage', async () => {
    mockVerifyClaimCode.mockResolvedValue({
      claim_session_token: 'jwt-claim-session-only',
      expires_in_seconds: 1200,
      serial_number: 'PB-XYZ9876543',
      public_token: 'tok-abc',
      masked_token: '••••-abc',
      sales_channel: 'RETAIL',
      design_name: 'Classic Round',
      product_name: 'Polymer',
    })

    renderWithQuery(
      <Routes>
        <Route path="/activate/:token" element={<ActivateTagPage />} />
      </Routes>,
      '/activate/tok-abc',
    )

    fireEvent.change(screen.getByLabelText(/One-Time Claim Code/i), {
      target: { value: 'ABCD2345' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Verify Claim Code/i }))

    expect(await screen.findByText(/Claim Code Verified/i)).toBeInTheDocument()
    const stored = window.sessionStorage.getItem('pawback:claim-session') ?? ''
    expect(stored).toContain('jwt-claim-session-only')
    expect(stored).not.toContain('ABCD2345')
    expect(stored).not.toContain('ABCD-2345')
  })

  it('shows Set up now / Activate later / Gift modes and hides buyer phone for Gift', async () => {
    mockGetDesign.mockResolvedValue({
      id: 'd-1',
      product_id: 'p-1',
      product_slug: 'polymer',
      product_name: 'Waterproof Polymer',
      product_material: 'Polymer',
      base_price_paise: 19900,
      starting_price_paise: 19900,
      slug: 'classic-round',
      name: 'Classic Round',
      description: 'Test',
      base_shape: 'ROUND',
      preview_image_url: null,
      template_configuration: {
        supports_phone: true,
        supports_message: false,
        max_name_length: 16,
        fonts: ['Manrope'],
        decorations: ['none'],
      },
      is_active: true,
      display_order: 1,
      manufacturing_info: null,
      dimensions: '30 mm',
      stock_quantity: 10,
      variants: [
        {
          id: 'v-1',
          design_id: 'd-1',
          colour: 'Forest Green',
          colour_hex: '#164E41',
          finish: 'Matte',
          shape: 'ROUND',
          additional_price_paise: 0,
          is_available: true,
        },
      ],
      created_at: '',
      updated_at: '',
    })

    renderWithQuery(
      <Routes>
        <Route path="/customize/:designId" element={<CustomizeTagPage />} />
      </Routes>,
      '/customize/d-1',
    )

    expect(await screen.findByText(/Set up my pet now/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Owner phone on tag/i)).toBeInTheDocument()

    fireEvent.click(screen.getByText(/This is a gift/i))
    await waitFor(() => {
      expect(screen.queryByLabelText(/Owner phone on tag/i)).not.toBeInTheDocument()
    })
  })
})
