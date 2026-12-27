import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProductsPage } from '@/pages/public/ProductsPage'
import { CustomizeTagPage } from '@/pages/public/CustomizeTagPage'
import { CartPage } from '@/pages/dashboard/CartPage'
import { studioApi } from '@/features/studio/studioApi'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
  }),
}))

function LoginLocationSpy() {
  const loc = useLocation()
  const fromPath = (loc.state as { from?: { pathname?: string } } | null)?.from?.pathname
  return <div>Login Redirect From: {fromPath}</div>
}

describe('Custom Pet QR Tag Design Studio', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('renders redesigned /products heading, categories, and design gallery', async () => {
    vi.spyOn(studioApi, 'listCategories').mockResolvedValue([
      {
        product_id: 'p1',
        slug: 'stainless-steel-qr-tag',
        name: 'Stainless Steel QR Tags',
        material: '304 stainless steel',
        description: 'Durable steel tags',
        image_url: '/images/tags/steel.png',
        dimensions: '35 mm',
        manufacturing_info: 'Laser marked',
        stock_quantity: 50,
        starting_price_paise: 29900,
        design_count: 5,
        available_finishes: ['Brushed', 'Matte'],
        available_shapes: ['ROUND', 'HEXAGON'],
      },
    ])
    vi.spyOn(studioApi, 'listDesigns').mockResolvedValue([
      {
        id: 'd1',
        product_id: 'p1',
        product_slug: 'stainless-steel-qr-tag',
        product_name: 'Stainless Steel QR Tags',
        product_material: '304 stainless steel',
        base_price_paise: 29900,
        starting_price_paise: 29900,
        slug: 'steel-classic-round',
        name: 'Classic Round',
        description: 'Timeless steel disc',
        base_shape: 'ROUND',
        preview_image_url: '/images/tags/steel.png',
        template_configuration: { fonts: ['Manrope'], decorations: ['paw'] },
        is_active: true,
        display_order: 1,
        manufacturing_info: null,
        dimensions: '35 mm',
        stock_quantity: 50,
        variants: [
          {
            id: 'v1',
            design_id: 'd1',
            colour: 'Silver',
            colour_hex: '#C9D1D5',
            finish: 'Brushed',
            shape: 'ROUND',
            additional_price_paise: 0,
            is_available: true,
          },
        ],
        created_at: '',
        updated_at: '',
      },
    ])

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ProductsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(
      await screen.findByText(/Design Your Pet's/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Start Designing/i })).toBeInTheDocument()
    expect(await screen.findByText('5 designs')).toBeInTheDocument()
    expect(await screen.findByText('Classic Round')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Select Design/i })).toBeInTheDocument()
  })

  it('updates live tag preview text, shape, and QR token metadata', () => {
    render(
      <TagPreviewCanvas
        shape="SHIELD"
        colourHex="#174C3C"
        finish="Metallic"
        petName="Rocky"
        font="Manrope"
        decoration="paw"
        qrTokenMasked="••••a1b2"
        dimensionsLabel="34 × 38 mm"
      />,
    )
    expect(screen.getByText('ROCKY')).toBeInTheDocument()
    expect(screen.getByText(/Real QR ••••a1b2/i)).toBeInTheDocument()
    expect(screen.getByText(/Metallic finish/i)).toBeInTheDocument()
  })

  it('does not expose unpaid SVG artwork download in CartPage', async () => {
    vi.spyOn(studioApi, 'getCart').mockResolvedValue({
      items: [
        {
          id: 'item-1',
          quantity: 1,
          line_total_paise: 29900,
          customization: {
            id: 'cust-1',
            pet_id: 'p1',
            pet_name: 'Milo',
            qr_tag_id: 'q1',
            qr_public_token: 'tok12345678',
            qr_public_url: 'http://localhost:5173/p/tok12345678',
            design_id: 'd1',
            design_name: 'Classic Round',
            product_id: 'prod1',
            product_name: 'Stainless Steel QR Tags',
            product_material: '304 stainless steel',
            variant_id: 'v1',
            unit_price_paise: 29900,
            preview_url: null,
            artwork_url: '/api/v1/customizations/cust-1/artwork',
            status: 'IN_CART',
            customization_data: {
              shape: 'ROUND',
              colour: 'Silver',
              colour_hex: '#C9D1D5',
              finish: 'Brushed',
              pet_name_display: 'Milo',
              font: 'Manrope',
              decoration: 'paw',
              qr_placement: 'center',
              owner_phone_print: null,
              short_message: null,
            },
            created_at: '',
            updated_at: '',
          },
        },
      ],
      item_count: 1,
      subtotal_paise: 29900,
      shipping_paise: 4900,
      free_shipping_threshold_paise: 59900,
      tax_paise: 0,
      total_paise: 34800,
      currency: 'INR',
      manufacturing_lead_time_text: '2–4 days',
    })

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <CartPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Classic Round')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^SVG$/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Print artwork unlocks after payment/i)).toBeInTheDocument()
  })

  it('persists guest customizer draft in localStorage across login redirect and restores it', async () => {
    const user = userEvent.setup()
    vi.spyOn(studioApi, 'getDesign').mockResolvedValue({
      id: 'd1',
      product_id: 'p1',
      product_slug: 'stainless-steel-qr-tag',
      product_name: 'Stainless Steel QR Tags',
      product_material: '304 stainless steel',
      base_price_paise: 29900,
      starting_price_paise: 29900,
      slug: 'steel-classic-round',
      name: 'Classic Round',
      description: 'Timeless steel disc',
      base_shape: 'ROUND',
      preview_image_url: '/images/tags/steel.png',
      template_configuration: { fonts: ['Manrope'], decorations: ['paw'], max_name_length: 14 },
      is_active: true,
      display_order: 1,
      manufacturing_info: null,
      dimensions: '35 mm',
      stock_quantity: 50,
      variants: [
        {
          id: 'v1',
          design_id: 'd1',
          colour: 'Silver',
          colour_hex: '#C9D1D5',
          finish: 'Brushed',
          shape: 'ROUND',
          additional_price_paise: 0,
          is_available: true,
        },
      ],
      created_at: '',
      updated_at: '',
    })

    const qc1 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { unmount } = render(
      <QueryClientProvider client={qc1}>
        <MemoryRouter initialEntries={['/customize/d1']}>
          <Routes>
            <Route path="/customize/:designId" element={<CustomizeTagPage />} />
            <Route path="/login" element={<LoginLocationSpy />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const nameInput = await screen.findByLabelText(/^Name on tag$/i)
    await user.clear(nameInput)
    await user.type(nameInput, 'Coco')
    await user.click(screen.getByRole('button', { name: /Increase quantity/i }))
    await user.click(screen.getByRole('button', { name: /Add to Cart/i }))

    expect(await screen.findByText('Login Redirect From: /customize/d1')).toBeInTheDocument()
    const rawDraft = window.localStorage.getItem('pawback:customizer-draft:d1')
    expect(rawDraft).not.toBeNull()
    expect(JSON.parse(rawDraft!)).toMatchObject({ petNameDisplay: 'Coco', quantity: 2 })
    expect(screen.queryByRole('button', { name: /Download SVG Artwork/i })).not.toBeInTheDocument()

    // Remount CustomizeTagPage simulating return from /login and verify restoration
    unmount()
    const qc2 = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc2}>
        <MemoryRouter initialEntries={['/customize/d1']}>
          <Routes>
            <Route path="/customize/:designId" element={<CustomizeTagPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(
      await screen.findByText(/Welcome back! We restored your custom tag design\./i),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/^Name on tag$/i)).toHaveValue('Coco')
  })
})
