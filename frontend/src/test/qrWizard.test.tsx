import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { QrManagementPage } from '@/pages/dashboard/QrManagementPage'
import { CreateQrTagWizardPage } from '@/pages/dashboard/CreateQrTagWizardPage'
import { petsApi } from '@/features/pets/petsApi'
import { qrApi } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import type { Pet } from '@/types/pet'
import type { QRTag } from '@/types/qr'
import type { MaterialCategorySummary, TagDesign } from '@/types/studio'

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'owner@example.com',
      full_name: 'Aarav Rao',
      phone: '+919876543210',
      role: 'OWNER',
      is_active: true,
      email_verified: true,
      created_at: '2026-12-01T00:00:00Z',
    },
  }),
}))

const mockPet: Pet = {
  id: 'pet-1',
  owner_id: 'user-1',
  name: 'Bruno',
  species: 'DOG',
  breed: 'Indie',
  gender: 'MALE',
  date_of_birth: null,
  approximate_age: '2 years',
  colour: 'Brown',
  identifying_marks: null,
  photo_url: null,
  medical_notes: null,
  public_medical_notes: null,
  allergies: null,
  medication: null,
  behaviour_notes: null,
  public_handling_instructions: null,
  missing_pet_instructions: null,
  microchip_number: null,
  sterilisation_status: 'STERILISED',
  public_show_phone: true,
  public_show_whatsapp: true,
  public_show_gender: true,
  public_show_breed: true,
  public_show_medical: false,
  status: 'ACTIVE',
  archived_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  emergency_contacts: [],
}

const mockTagWithDesign: QRTag = {
  id: 'tag-1',
  pet_id: 'pet-1',
  public_token: 'abc123def456ghi789jkl012',
  masked_token: '••••l012',
  public_url: 'http://localhost:5173/p/abc123def456ghi789jkl012',
  label: 'Everyday Collar',
  status: 'ACTIVE',
  activated_at: '2026-12-01T00:00:00Z',
  revoked_at: null,
  replaced_by_id: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  latest_design: {
    customization_id: 'cust-1',
    design_id: 'design-1',
    design_name: 'Minimal Round',
    product_name: 'Acrylic QR Tags',
    product_material: 'Cast acrylic',
    shape: 'ROUND',
    colour: 'Sage green',
    colour_hex: '#8BA88E',
    finish: 'Glossy',
    pet_name_display: 'Bruno',
    font: 'Manrope',
    decoration: 'paw',
    qr_placement: 'center',
    unit_price_paise: 19900,
    artwork_url: '/api/v1/tag-customizations/cust-1/artwork.svg',
    updated_at: '2026-12-02T00:00:00Z',
  },
}

const mockCategory: MaterialCategorySummary = {
  product_id: 'prod-acrylic',
  slug: 'acrylic-qr-tag',
  name: 'Acrylic QR Tags',
  material: 'Cast acrylic',
  description: 'Vibrant waterproof acrylic tags',
  image_url: '/images/tags/acrylic.png',
  dimensions: '35 mm',
  manufacturing_info: 'UV printed & sealed',
  stock_quantity: 50,
  starting_price_paise: 19900,
  design_count: 6,
  available_finishes: ['Glossy', 'Matte'],
  available_shapes: ['ROUND', 'HEXAGON'],
}

const mockDesign: TagDesign = {
  id: 'design-1',
  product_id: 'prod-acrylic',
  product_slug: 'acrylic-qr-tag',
  product_name: 'Acrylic QR Tags',
  product_material: 'Cast acrylic',
  base_price_paise: 19900,
  starting_price_paise: 19900,
  slug: 'acrylic-minimal-round',
  name: 'Minimal Round',
  description: 'Clean everyday acrylic tag',
  base_shape: 'ROUND',
  preview_image_url: '/images/tags/acrylic.png',
  template_configuration: {
    fonts: ['Manrope', 'Inter'],
    decorations: ['none', 'paw', 'heart'],
    qr_placements: ['center', 'bottom'],
    supports_two_sided: false,
    max_name_length: 14,
  },
  is_active: true,
  display_order: 1,
  manufacturing_info: 'UV printed',
  dimensions: '35 mm',
  stock_quantity: 50,
  variants: [
    {
      id: 'var-1',
      design_id: 'design-1',
      colour: 'Sage green',
      colour_hex: '#8BA88E',
      finish: 'Glossy',
      shape: 'ROUND',
      additional_price_paise: 0,
      is_available: true,
    },
  ],
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

function renderWithRouter(ui: React.ReactElement, initialEntry: string, routePath: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={routePath} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('QR Tag Design & Generation Wizard integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(petsApi, 'get').mockResolvedValue(mockPet)
    vi.spyOn(qrApi, 'fetchBlob').mockRejectedValue(new Error('no blob in jsdom'))
    vi.spyOn(studioApi, 'listCategories').mockResolvedValue([mockCategory])
    vi.spyOn(studioApi, 'listDesigns').mockResolvedValue([mockDesign])
  })

  it('prioritises physical tag design on QrManagementPage with refined copy, View QR modal, and More Actions menu', async () => {
    const user = userEvent.setup()
    vi.spyOn(qrApi, 'listForPet').mockResolvedValue([mockTagWithDesign])
    vi.spyOn(studioApi, 'listOrders').mockResolvedValue([])

    renderWithRouter(
      <QrManagementPage />,
      '/dashboard/pets/pet-1/qr-tags',
      '/dashboard/pets/:petId/qr-tags',
    )

    // Refined terminology & product-first hierarchy
    expect(await screen.findByRole('heading', { name: /Bruno's Tags/i })).toBeInTheDocument()
    expect(screen.getByText(/Tag Design Studio/i)).toBeInTheDocument()
    const ctaLink = screen.getByRole('link', { name: /Design a Physical Tag/i })
    expect(ctaLink).toHaveAttribute('href', '/dashboard/pets/pet-1/qr-tags/create')

    // Saved design attributes + primary physical actions
    expect(screen.getByText('Minimal Round')).toBeInTheDocument()
    expect(screen.getByText('Acrylic QR Tags')).toBeInTheDocument()
    expect(screen.getByText('Sage green')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Custom Tag SVG/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Get This Tag Made/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Edit Tag Design/i })).toHaveAttribute(
      'href',
      '/dashboard/pets/pet-1/qr-tags/create?tagId=tag-1',
    )

    // Secondary actions live inside More Actions menu
    await user.click(screen.getByRole('button', { name: /More Actions/i }))
    expect(screen.getByRole('menuitem', { name: /Download PNG/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Download SVG/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Print Artwork/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Replace QR/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Revoke QR/i })).toBeInTheDocument()

    // View QR opens the reveal dialog cleanly
    await user.click(screen.getByRole('button', { name: /^View QR$/i }))
    expect(screen.getByRole('dialog', { name: /QR identity for Bruno/i })).toBeInTheDocument()
  })

  it('shows ordered state with real order ref and hides purchase CTA on revoked tags', async () => {
    const revokedTag: QRTag = {
      ...mockTagWithDesign,
      id: 'tag-revoked',
      status: 'REVOKED',
      revoked_at: '2026-12-05T00:00:00Z',
    }
    vi.spyOn(qrApi, 'listForPet').mockResolvedValue([mockTagWithDesign, revokedTag])
    vi.spyOn(studioApi, 'listOrders').mockResolvedValue([
      {
        id: 'ord-1',
        order_number: 'PB-2026-ABC123',
        status: 'PROCESSING',
        payment_status: 'PAID',
        payment_state: 'captured',
        fulfilment_status: 'production_queue',
        subtotal_paise: 19900,
        shipping_paise: 4900,
        tax_paise: 0,
        total_paise: 24800,
        currency: 'INR',
        shipping_address_snapshot: {
          full_name: 'Aarav',
          phone: '+919876543210',
          address_line1: '12 MG Road',
          city: 'Bengaluru',
          state: 'KA',
          postal_code: '560001',
          country: 'India',
        },
        notes: null,
        items: [
          {
            id: 'oi-1',
            product_id: 'prod-1',
            design_id: 'design-1',
            customization_id: 'cust-1',
            pet_id: 'pet-1',
            qr_tag_id: 'tag-1',
            quantity: 1,
            unit_price_paise: 19900,
            total_price_paise: 19900,
            manufacturing_configuration_snapshot: {
              product_name: 'Acrylic QR Tags',
              product_material: 'Cast acrylic',
              design_name: 'Minimal Round',
              pet_name_registered: 'Bruno',
              qr_token_masked: '••••l012',
              qr_public_url: 'http://localhost:5173/p/abc',
              customization: {
                shape: 'ROUND',
                colour: 'Sage green',
                colour_hex: '#8BA88E',
                finish: 'Glossy',
                pet_name_display: 'Bruno',
                font: 'Manrope',
                decoration: 'paw',
              },
            },
          },
        ],
        created_at: '2026-12-02T00:00:00Z',
      },
    ])

    renderWithRouter(
      <QrManagementPage />,
      '/dashboard/pets/pet-1/qr-tags',
      '/dashboard/pets/:petId/qr-tags',
    )

    expect(await screen.findByText(/Ordered • PB-2026-ABC123/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /View Order \(PB-2026-ABC123\)/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Get This Tag Made/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Past & Inactive Identities \(1\)/i)).toBeInTheDocument()
  })

  it('walks through Material -> Design -> Customise in CreateQrTagWizardPage and updates live preview', async () => {
    const user = userEvent.setup()
    vi.spyOn(qrApi, 'listForPet').mockResolvedValue([])

    renderWithRouter(
      <CreateQrTagWizardPage />,
      '/dashboard/pets/pet-1/qr-tags/create',
      '/dashboard/pets/:petId/qr-tags/create',
    )

    // Step 1: Select Material
    expect(await screen.findByText(/Step 1: Select Physical Tag Material/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Select Material/i }))

    // Step 2: Select Design
    expect(await screen.findByText('Minimal Round')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Select Design/i }))

    // Step 3: Customise Tag + Live Preview updates
    expect(await screen.findByText('BRUNO')).toBeInTheDocument()
    const nameInput = screen.getByLabelText(/Pet name on tag/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Rocky')
    expect(screen.getByText('ROCKY')).toBeInTheDocument()

    // Two-sided "Back" option must NOT appear on single-sided acrylic design
    expect(screen.queryByRole('button', { name: /Back \(Two-Sided\)/i })).not.toBeInTheDocument()
  })
})
