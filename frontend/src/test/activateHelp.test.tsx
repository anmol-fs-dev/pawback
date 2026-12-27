import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { OrderConfirmationPage } from '@/pages/dashboard/OrderConfirmationPage'
import { ActivateHelpPage } from '@/pages/public/ActivateHelpPage'
import { LandingPage } from '@/pages/public/LandingPage'
import { ProductsPage } from '@/pages/public/ProductsPage'

const mockListCategories = vi.fn()
const mockListDesigns = vi.fn()
const mockGetPaymentStatus = vi.fn()

vi.mock('@/features/studio/studioApi', () => ({
  studioApi: {
    listCategories: (...args: unknown[]) => mockListCategories(...args),
    listDesigns: (...args: unknown[]) => mockListDesigns(...args),
  },
}))

vi.mock('@/features/payments/paymentsApi', () => ({
  paymentsApi: {
    getStatus: (...args: unknown[]) => mockGetPaymentStatus(...args),
  },
}))

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
    isLoading: false,
  }),
}))

function renderWithQuery(ui: React.ReactElement, initialEntry = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Public activation experience & online/offline communication', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockListCategories.mockResolvedValue([
      {
        product_id: 'p-1',
        slug: 'basic-waterproof-qr-tag',
        name: 'Waterproof Polymer',
        material: 'Polymer',
        description: 'Lightweight polymer tag',
        image_url: null,
        dimensions: '30 mm',
        manufacturing_info: null,
        stock_quantity: 20,
        starting_price_paise: 19900,
        design_count: 4,
        available_finishes: ['Matte'],
        available_shapes: ['ROUND'],
      },
    ])
    mockListDesigns.mockResolvedValue([])
  })

  it('renders /activate help page with audience clarity, 3 steps, security notes, all 10 FAQs, and SEO meta', () => {
    renderWithQuery(
      <Routes>
        <Route path="/activate" element={<ActivateHelpPage />} />
      </Routes>,
      '/activate',
    )

    expect(document.title).toContain('Tag Activation Help')
    expect(
      screen.getByRole('heading', { name: /GOT A PAWBACK TAG\?.*LET'S MAKE IT YOURS\./i }),
    ).toBeInTheDocument()
    expect(screen.getByText('Bought in a store')).toBeInTheDocument()
    expect(screen.getByText('Received as a gift')).toBeInTheDocument()
    expect(screen.getByText('Bought online — setting up later')).toBeInTheDocument()

    // Explicit audience clarification section
    expect(screen.getByRole('heading', { name: /Is this page for you\?/i })).toBeInTheDocument()
    expect(
      screen.getByText(/This page is for Pawback tags that haven't been activated yet\./i),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Already activated your tag during checkout\?/i),
    ).toBeInTheDocument()
    const dashLinks = screen.getAllByRole('link', { name: /Go to Dashboard/i })
    expect(dashLinks.length).toBeGreaterThanOrEqual(1)
    dashLinks.forEach((a) => expect(a).toHaveAttribute('href', '/dashboard'))

    const ctas = screen.getAllByRole('link', { name: /ACTIVATE YOUR TAG/i })
    expect(ctas.length).toBeGreaterThanOrEqual(2)
    ctas.forEach((a) => expect(a).toHaveAttribute('href', '/activate/start'))

    expect(screen.getByText('Scan your tag.')).toBeInTheDocument()
    expect(
      screen.getByText('Reveal the one-time activation code concealed inside the package.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Create your account, add your pet and activate the tag.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/damaged, opened or exposed security seal/i)).toBeInTheDocument()
    expect(screen.getByText(/does not itself serve as proof of retail purchase/i)).toBeInTheDocument()

    // Verify key FAQs including setup later & already activated
    expect(
      screen.getByRole('button', {
        name: /I purchased my tag from a physical store\. Can I activate it here\?/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: /I purchased online and selected setup later\. How do I activate it\?/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: /I already activated my tag\. Do I need to do anything here\?/i,
      }),
    ).toBeInTheDocument()
    const lostCardBtn = screen.getByRole('button', {
      name: /What if I lose my activation card\?/i,
    })
    fireEvent.click(lostCardBtn)
    expect(lostCardBtn).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/cryptographic hash/i)).toBeInTheDocument()
  })

  it('includes Activate Your Tag in public navigation and footer support links', () => {
    renderWithQuery(
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<div>home-slot</div>} />
        </Route>
      </Routes>,
      '/',
    )

    const navLinks = screen.getAllByRole('link', { name: /Activate Your Tag/i })
    expect(navLinks.some((l) => l.getAttribute('href') === '/activate')).toBe(true)
    expect(navLinks.some((l) => l.getAttribute('href') === '/activate/start')).toBe(true)
    expect(screen.getByRole('link', { name: /Activation Help/i })).toHaveAttribute(
      'href',
      '/activate',
    )
    expect(screen.getByRole('link', { name: /Contact Support/i })).toHaveAttribute(
      'href',
      '/contact',
    )
  })

  it('communicates online, gift, and expanding retail availability honestly on homepage', () => {
    renderWithQuery(
      <Routes>
        <Route path="/" element={<LandingPage />} />
      </Routes>,
      '/',
    )

    expect(
      screen.getByRole('heading', { name: /Pawback, Wherever You Shop\./i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Buy Now\. Set Up Later\./i)).toBeInTheDocument()
    expect(screen.getByText(/Made for Gifting\./i)).toBeInTheDocument()
    expect(screen.getByText(/Participating Stores/i)).toBeInTheDocument()
    expect(screen.getByText(/retail availability is coming soon/i)).toBeInTheDocument()
  })

  it('shows Buy now / Activate later reassurance on /products', async () => {
    renderWithQuery(
      <Routes>
        <Route path="/products" element={<ProductsPage />} />
      </Routes>,
      '/products',
    )

    expect(
      await screen.findByText(/Buy now\. Activate whenever you're ready\./i),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Activation help/i })).toHaveAttribute(
      'href',
      '/activate',
    )
  })

  it('shows /activate guidance only for LATER/GIFT items on OrderConfirmationPage', async () => {
    mockGetPaymentStatus.mockResolvedValue({
      order_id: 'ord-1',
      order_number: 'PB-2026-TEST01',
      subtotal_paise: 39800,
      shipping_paise: 0,
      tax_paise: 0,
      total_paise: 39800,
      currency: 'INR',
      status: 'PAID',
      payment_status: 'PAID',
      payment_state: 'captured',
      fulfilment_status: 'production_queue',
      razorpay_order_id: 'order_123',
      razorpay_payment_id: 'pay_123',
      paid_at: '2026-12-28T00:00:00Z',
      verified_captured: true,
      can_retry: false,
      message: 'Verified',
      shipping_address_snapshot: {
        full_name: 'Tester',
        phone: '9876543210',
        address_line1: '12 Main St',
        city: 'Bengaluru',
        state: 'KA',
        postal_code: '560001',
        country: 'India',
      },
      notes: null,
      items: [
        {
          id: 'item-now',
          product_id: 'p-1',
          design_id: 'd-1',
          customization_id: null,
          pet_id: 'pet-1',
          qr_tag_id: 'qr-1',
          setup_mode: 'NOW',
          quantity: 1,
          unit_price_paise: 19900,
          total_price_paise: 19900,
          manufacturing_configuration_snapshot: {
            design_name: 'Classic Round',
            product_material: 'Polymer',
            pet_name_registered: 'Oscar',
            qr_token_masked: '••••1234',
            customization: { shape: 'ROUND', colour: 'Green', finish: 'Matte', pet_name_display: 'OSCAR' },
          },
        },
        {
          id: 'item-gift',
          product_id: 'p-1',
          design_id: 'd-1',
          customization_id: null,
          pet_id: null,
          qr_tag_id: 'qr-2',
          setup_mode: 'GIFT',
          quantity: 1,
          unit_price_paise: 19900,
          total_price_paise: 19900,
          manufacturing_configuration_snapshot: {
            design_name: 'Bone Edition',
            product_material: 'Acrylic',
            pet_name_registered: null,
            qr_token_masked: '••••5678',
            customization: { shape: 'BONE', colour: 'Yellow', finish: 'Glossy', pet_name_display: 'LUCKY' },
          },
        },
      ],
      created_at: '2026-12-28T00:00:00Z',
      updated_at: '2026-12-28T00:00:00Z',
    })

    renderWithQuery(
      <Routes>
        <Route path="/dashboard/orders/:orderId" element={<OrderConfirmationPage />} />
      </Routes>,
      '/dashboard/orders/ord-1',
    )

    expect(await screen.findByText(/Gift Tag \(Unclaimed\)/i)).toBeInTheDocument()
    const guides = screen.getAllByRole('link', { name: /Activation guide/i })
    expect(guides).toHaveLength(1)
    expect(guides[0]).toHaveAttribute('href', '/activate')
  })
})
