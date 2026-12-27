import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { HowItWorksPage } from '@/pages/public/HowItWorksPage'

describe('HowItWorksPage product explainer', () => {
  it('renders dedicated owner journey, 5-stage finder flow, profile showcase, and GPS distinction', () => {
    render(
      <MemoryRouter>
        <HowItWorksPage />
      </MemoryRouter>,
    )

    // Hero
    expect(
      screen.getByRole('heading', { name: /A TAG THAT DOES MORE THAN SAY THEIR NAME\./i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /EXPLORE OUR TAGS/i })).toBeInTheDocument()

    // 4-step owner journey
    expect(screen.getByText(/FIND THEIR PERFECT TAG/i)).toBeInTheDocument()
    expect(screen.getByText(/MAKE IT THEIRS/i)).toBeInTheDocument()
    expect(screen.getByText(/SET UP THEIR DIGITAL PROFILE/i)).toBeInTheDocument()
    expect(screen.getByText(/ATTACH IT AND YOU'RE READY/i)).toBeInTheDocument()

    // 5-stage finder journey
    expect(screen.getByText(/A FINDER SPOTS YOUR PET/i)).toBeInTheDocument()
    expect(screen.getByText(/THEY SCAN THE QR CODE/i)).toBeInTheDocument()
    expect(screen.getByText(/THEY IDENTIFY YOUR PET/i)).toBeInTheDocument()
    expect(screen.getByText(/THEY CONTACT YOU/i)).toBeInTheDocument()
    expect(screen.getByText(/YOU WORK TOWARDS A REUNION/i)).toBeInTheDocument()

    // Profile control + GPS clarity + final CTA
    expect(screen.getByText(/YOU CONTROL YOUR PET'S PUBLIC INFORMATION\./i)).toBeInTheDocument()
    expect(screen.getByText(/^WHAT PAWBACK DOES$/i)).toBeInTheDocument()
    expect(screen.getByText(/^WHAT PAWBACK DOESN'T DO$/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /SHOP ALL QR TAGS/i })).toBeInTheDocument()
  })
})
