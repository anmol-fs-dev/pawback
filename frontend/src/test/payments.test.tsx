import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { paymentsApi } from '@/features/payments/paymentsApi'
import * as checkoutRunner from '@/features/payments/runRazorpayCheckout'
import { studioApi } from '@/features/studio/studioApi'
import { CartPage } from '@/pages/dashboard/CartPage'
import { OrderConfirmationPage } from '@/pages/dashboard/OrderConfirmationPage'
import type { CartSummary, PaymentStatusResponse } from '@/types/studio'

const mockUser = {
  id: 'u-1',
  full_name: 'Aarav Sharma',
  email: 'aarav@example.com',
  phone: '+919876543210',
  role: 'OWNER' as const,
  preferred_contact_method: 'PHONE' as const,
  email_verified: true,
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

const mockCart: CartSummary = {
  items: [
    {
      id: 'ci-1',
      quantity: 1,
      line_total_paise: 29900,
      customization: {
        id: 'cust-1',
        pet_id: 'pet-1',
        pet_name: 'Milo',
        qr_tag_id: 'qr-1',
        qr_public_token: 'TOKEN12345678',
        qr_public_url: 'http://localhost:5173/p/TOKEN12345678',
        design_id: 'd-1',
        design_name: 'Classic Round',
        product_id: 'p-1',
        product_name: 'Stainless Steel QR Tags',
        product_material: '304 Stainless Steel',
        variant_id: 'v-1',
        customization_data: {
          shape: 'ROUND',
          colour: 'Silver',
          colour_hex: '#C9D1D5',
          finish: 'Brushed',
          pet_name_display: 'Milo',
          font: 'Manrope',
          decoration: 'paw',
        },
        unit_price_paise: 29900,
        preview_url: null,
        artwork_url: null,
        status: 'IN_CART',
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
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
  manufacturing_lead_time_text: 'Made to order in 2–4 business days.',
}

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshUser: vi.fn(),
  }),
}))

function renderWithProviders(ui: React.ReactElement, initialEntries: string[]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Razorpay Test Mode checkout UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('handles checkout dismissal and retry without duplicating orders, then navigates after verification', async () => {
    const user = userEvent.setup()
    vi.spyOn(studioApi, 'getCart').mockResolvedValue(mockCart)

    const createSpy = vi.spyOn(paymentsApi, 'createOrder').mockResolvedValue({
      order_id: 'ord-test-1',
      order_number: 'PB-2026-TEST01',
      razorpay_order_id: 'order_test_001',
      razorpay_key_id: 'rzp_test_key123',
      amount_paise: 34800,
      currency: 'INR',
      mode: 'test',
      payment_state: 'pending',
      fulfilment_status: 'awaiting_payment',
      prefill_name: 'Aarav Sharma',
      prefill_email: 'aarav@example.com',
      prefill_contact: '+919876543210',
    })

    const statusPayload: PaymentStatusResponse = {
      order_id: 'ord-test-1',
      order_number: 'PB-2026-TEST01',
      subtotal_paise: 29900,
      shipping_paise: 4900,
      tax_paise: 0,
      total_paise: 34800,
      currency: 'INR',
      status: 'PAID',
      payment_status: 'PAID',
      payment_state: 'captured',
      fulfilment_status: 'production_queue',
      razorpay_order_id: 'order_test_001',
      razorpay_payment_id: 'pay_test_001',
      paid_at: '2026-12-27T12:00:00Z',
      verified_captured: true,
      can_retry: false,
      message: 'Payment verified and captured. Your tag order is in the production queue.',
      shipping_address_snapshot: {
        full_name: 'Aarav Sharma',
        phone: '+919876543210',
        address_line1: '12 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560001',
        country: 'India',
      },
      notes: null,
      items: [],
      created_at: '2026-12-27T11:55:00Z',
      updated_at: '2026-12-27T12:00:00Z',
    }
    vi.spyOn(paymentsApi, 'getStatus').mockResolvedValue(statusPayload)

    let callNum = 0
    vi.spyOn(checkoutRunner, 'launchRazorpayCheckout').mockImplementation(async (ord, cbs) => {
      callNum += 1
      if (callNum === 1) {
        cbs.onDismissed(ord)
      } else {
        cbs.onVerified({ verified: true, captured: true, order: statusPayload })
      }
    })

    renderWithProviders(
      <Routes>
        <Route path="/cart" element={<CartPage />} />
        <Route path="/dashboard/orders/:orderId" element={<OrderConfirmationPage />} />
      </Routes>,
      ['/cart'],
    )

    expect(await screen.findByText(/Pay Securely with Razorpay/i)).toBeInTheDocument()
    expect(screen.getByText(/^Test Mode$/i)).toBeInTheDocument()
    expect(screen.getByText(/Cash on Delivery is not available/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Address line 1/i), '12 MG Road')
    await user.type(screen.getByLabelText(/^City/i), 'Bengaluru')
    await user.type(screen.getByLabelText(/^State/i), 'Karnataka')
    await user.type(screen.getByLabelText(/PIN code/i), '560001')

    await user.click(screen.getByRole('button', { name: /Pay Securely with Razorpay/i }))
    expect(await screen.findByText(/Checkout closed before payment/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Retry Payment/i })).toBeInTheDocument()

    // Retry reuses existing order_id
    await user.click(screen.getByRole('button', { name: /Retry Payment/i }))
    await waitFor(() => {
      expect(createSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ order_id: 'ord-test-1' }),
      )
    })
    expect(
      await screen.findByText(/Payment Verified — Order Confirmed!/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/Fulfilment: Production Queue/i)).toBeInTheDocument()
  })

  it('keeps authorized-only orders out of production queue and locks artwork download', async () => {
    vi.spyOn(paymentsApi, 'getStatus').mockResolvedValue({
      order_id: 'ord-auth-1',
      order_number: 'PB-2026-AUTH01',
      subtotal_paise: 29900,
      shipping_paise: 4900,
      tax_paise: 0,
      total_paise: 34800,
      currency: 'INR',
      status: 'PAYMENT_PENDING',
      payment_status: 'PENDING',
      payment_state: 'authorized',
      fulfilment_status: 'awaiting_payment',
      razorpay_order_id: 'order_auth_001',
      razorpay_payment_id: 'pay_auth_001',
      paid_at: null,
      verified_captured: false,
      can_retry: false,
      message: 'Payment is authorized and awaiting capture confirmation.',
      shipping_address_snapshot: {
        full_name: 'Aarav Sharma',
        phone: '+919876543210',
        address_line1: '12 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560001',
        country: 'India',
      },
      notes: null,
      items: [
        {
          id: 'oi-1',
          product_id: 'p-1',
          design_id: 'd-1',
          customization_id: 'cust-1',
          pet_id: 'pet-1',
          qr_tag_id: 'qr-1',
          quantity: 1,
          unit_price_paise: 29900,
          total_price_paise: 29900,
          manufacturing_configuration_snapshot: {
            design_name: 'Classic Round',
            product_material: '304 Stainless Steel',
            pet_name_registered: 'Milo',
            qr_token_masked: '••••5678',
          },
        },
      ],
      created_at: '2026-12-27T11:55:00Z',
      updated_at: '2026-12-27T11:56:00Z',
    })

    renderWithProviders(
      <Routes>
        <Route path="/dashboard/orders/:orderId" element={<OrderConfirmationPage />} />
      </Routes>,
      ['/dashboard/orders/ord-auth-1'],
    )

    expect(
      await screen.findByText(/Payment Authorized — Awaiting Capture/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/Fulfilment: Awaiting Payment/i)).toBeInTheDocument()
    expect(screen.getByText(/Artwork unlocks after capture/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Artwork SVG/i })).not.toBeInTheDocument()
  })
})
