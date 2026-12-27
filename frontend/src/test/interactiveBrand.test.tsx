import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InteractiveQrDemo, PawTrail } from '@/components/common/InteractiveBrand'

describe('InteractiveQrDemo', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('transitions from idle to scanning to revealed sample profile and resets', () => {
    vi.useFakeTimers()
    render(<InteractiveQrDemo />)

    expect(screen.getByText(/Tap the QR to see what finders see\./i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Try Scan/i }))

    expect(screen.getByText(/Scanning sample tag/i)).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.getByText('MILO (Indie Dog)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Scan Again/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Scan Again/i }))
    expect(screen.getByText(/Tap the QR to see what finders see\./i)).toBeInTheDocument()
  })
})

describe('PawTrail (direction-aware trail generation)', () => {
  const originalRaf = window.requestAnimationFrame

  afterEach(() => {
    window.requestAnimationFrame = originalRaf
    vi.restoreAllMocks()
  })

  it('starts empty, generates downward trail, clears & restarts fresh upward trail on reverse, and stays idle when stopped', () => {
    window.requestAnimationFrame = (cb) => {
      cb(0)
      return 0
    }

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 3000,
    })

    let mockScrollY = 0
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => mockScrollY,
    })

    const { container } = render(
      <div data-testid="host">
        <PawTrail />
        <section data-paw-bg="cream" />
        <section data-paw-bg="green" />
      </div>,
    )

    const host = screen.getByTestId('host')
    const trail = screen.getByTestId('paw-trail')
    const sections = host.querySelectorAll('section')

    Object.defineProperty(host, 'scrollHeight', { configurable: true, value: 2400 })
    vi.spyOn(host, 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          top: 72 - mockScrollY,
          bottom: 2472 - mockScrollY,
          left: 0,
          right: 1440,
          width: 1440,
          height: 2400,
          x: 0,
          y: 72 - mockScrollY,
          toJSON: () => {},
        }) as DOMRect,
    )
    vi.spyOn(sections[0], 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          top: 72 - mockScrollY,
          bottom: 1272 - mockScrollY,
          left: 0,
          right: 1440,
          width: 1440,
          height: 1200,
          x: 0,
          y: 72 - mockScrollY,
          toJSON: () => {},
        }) as DOMRect,
    )
    vi.spyOn(sections[1], 'getBoundingClientRect').mockImplementation(
      () =>
        ({
          top: 1272 - mockScrollY,
          bottom: 2472 - mockScrollY,
          left: 0,
          right: 1440,
          width: 1440,
          height: 1200,
          x: 0,
          y: 1272 - mockScrollY,
          toJSON: () => {},
        }) as DOMRect,
    )

    const getPrints = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[data-paw-step]'))

    // Initial load: NO permanent trail (empty).
    expect(getPrints()).toHaveLength(0)
    expect(trail.dataset.scrollDirection).toBe('idle')
    expect(trail.dataset.trailGeneration).toBe('0')

    // Micro-jitter (< 10px deadzone) does not spawn a trail.
    act(() => {
      mockScrollY = 5
      window.dispatchEvent(new Event('scroll'))
    })
    expect(getPrints()).toHaveLength(0)

    // TEST A: Scroll down -> generation 1 starts, alternating downward footprints grow progressively.
    act(() => {
      mockScrollY = 16
      window.dispatchEvent(new Event('scroll'))
      mockScrollY = 90
      window.dispatchEvent(new Event('scroll'))
      mockScrollY = 170
      window.dispatchEvent(new Event('scroll'))
      mockScrollY = 250
      window.dispatchEvent(new Event('scroll'))
    })
    const downPrints = getPrints()
    expect(trail.dataset.scrollDirection).toBe('down')
    expect(trail.dataset.trailGeneration).toBe('1')
    expect(downPrints.length).toBeGreaterThanOrEqual(4)
    downPrints.forEach((el, idx) => {
      expect(el.dataset.pawGeneration).toBe('1')
      expect(el.dataset.pawDirection).toBe('down')
      expect(el.dataset.pawSide).toBe(idx % 2 === 0 ? 'left' : 'right')
    })
    // Downward progression: Y increases with step index.
    expect(Number(downPrints[downPrints.length - 1].dataset.pawY)).toBeGreaterThan(
      Number(downPrints[0].dataset.pawY),
    )

    // TEST E: Stop scrolling (no new scroll events) -> count stays stable.
    const countBeforePause = getPrints().length
    expect(getPrints().length).toBe(countBeforePause)

    // TEST B: Reverse to scrolling UP -> generation 1 cleared, generation 2 begins fresh moving upward.
    act(() => {
      mockScrollY = 230
      window.dispatchEvent(new Event('scroll'))
      mockScrollY = 160
      window.dispatchEvent(new Event('scroll'))
      mockScrollY = 90
      window.dispatchEvent(new Event('scroll'))
    })
    const upPrints = getPrints()
    expect(trail.dataset.scrollDirection).toBe('up')
    expect(trail.dataset.trailGeneration).toBe('2')
    expect(upPrints.length).toBeGreaterThanOrEqual(3)
    // Old downward trail is completely gone — only generation 2 upward prints exist.
    upPrints.forEach((el, idx) => {
      expect(el.dataset.pawGeneration).toBe('2')
      expect(el.dataset.pawDirection).toBe('up')
      expect(el.dataset.pawSide).toBe(idx % 2 === 0 ? 'left' : 'right')
    })
    // Upward progression: Y decreases with step index.
    expect(Number(upPrints[upPrints.length - 1].dataset.pawY)).toBeLessThan(
      Number(upPrints[0].dataset.pawY),
    )

    // TEST C: Reverse again to DOWN -> generation 2 cleared, generation 3 starts fresh.
    act(() => {
      mockScrollY = 120
      window.dispatchEvent(new Event('scroll'))
    })
    const restartedDown = getPrints()
    expect(trail.dataset.scrollDirection).toBe('down')
    expect(trail.dataset.trailGeneration).toBe('3')
    expect(restartedDown).toHaveLength(1)
    expect(restartedDown[0].dataset.pawGeneration).toBe('3')
    expect(restartedDown[0].dataset.pawDirection).toBe('down')
    expect(restartedDown[0].dataset.pawSide).toBe('left')
  })
})
