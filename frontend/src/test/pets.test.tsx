import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AddPetPage } from '@/pages/dashboard/AddPetPage'
import { PetStatusBadge } from '@/features/pets/PetStatusBadge'

function renderWithQuery(ui: React.ReactElement, path = '/dashboard/pets/new') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Phase 2 pet management UI tests', () => {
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

  it('requires pet name and photograph before submitting Add Pet form', async () => {
    const user = userEvent.setup()
    renderWithQuery(
      <Routes>
        <Route path="/dashboard/pets/new" element={<AddPetPage />} />
      </Routes>,
    )

    await user.click(screen.getByRole('button', { name: /Save Pet Profile/i }))
    expect(await screen.findByText(/enter your pet/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Pet name/i), 'Bruno')
    await user.click(screen.getByRole('button', { name: /Save Pet Profile/i }))
    expect(await screen.findByText(/photograph is required/i)).toBeInTheDocument()
  })
})
