import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '@/features/auth/AuthContext'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { LandingPage } from '@/pages/public/LandingPage'

function renderWithProviders(ui: React.ReactElement, initialEntries: string[] = ['/']) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe('Phase 1 frontend smoke & validation tests', () => {
  it('renders landing page primary CTA and recovery flow', () => {
    renderWithProviders(<LandingPage />)
    expect(screen.getByRole('button', { name: /SHOP QR TAGS/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /LOST\? LET'S GET THEM HOME\./i })).toBeInTheDocument()
    expect(screen.getByText(/TAG YOUR PET\./i)).toBeInTheDocument()
    expect(screen.getByText(/SOMEONE FINDS THEM\./i)).toBeInTheDocument()
    expect(screen.getByText(/THEY SCAN THE TAG\./i)).toBeInTheDocument()
    expect(screen.getByText(/YOU RECONNECT\./i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /SHOP PAWBACK TAGS/i })).toBeInTheDocument()
  })

  it('validates login form before submission', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      ['/login'],
    )

    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText(/Enter a valid email address/i)).toBeInTheDocument()
    expect(await screen.findByText(/Password is required/i)).toBeInTheDocument()
  })

  it('validates registration form password match and terms acceptance', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>,
      ['/register'],
    )

    await user.type(screen.getByLabelText(/Full name/i), 'Maya Verma')
    await user.type(screen.getByLabelText(/Email address/i), 'maya@example.com')
    await user.type(screen.getByLabelText(/Mobile number/i), '9876543210')
    await user.type(screen.getByLabelText(/^Password$/i), 'StrongPass1')
    await user.type(screen.getByLabelText(/Confirm password/i), 'DifferentPass1')
    await user.click(screen.getByRole('button', { name: /Create Account/i }))

    expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument()
    expect(
      await screen.findByText('Please accept the Terms of Service and Privacy Policy.'),
    ).toBeInTheDocument()
  })
})
