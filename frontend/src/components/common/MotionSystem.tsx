import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Phone, QrCode } from 'lucide-react'
import { cn } from '@/lib/utils'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ---------------- ScrollReveal ---------------- */
export type RevealVariant =
  | 'fade-up'
  | 'slide-left'
  | 'slide-right'
  | 'scale-settle'
  | 'clip-up'
  | 'pop'

interface ScrollRevealProps {
  children: React.ReactNode
  variant?: RevealVariant
  delayMs?: number
  className?: string
  /** Set true for above-the-fold hero elements that animate immediately on mount. */
  immediate?: boolean
}

/**
 * Safe scroll reveal:
 * - Never leaves content stuck at opacity: 0 (immediate viewport check + safety timeout fallback).
 * - Uses transform/opacity only (no clip-path clipping condensed Anton headings).
 * - Removes transform after settling (transform: none) for crisp text & normal stacking.
 */
export function ScrollReveal({
  children,
  variant = 'fade-up',
  delayMs = 0,
  className,
  immediate = false,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState<boolean>(() => {
    if (immediate) return true
    if (typeof window === 'undefined') return true
    return prefersReducedMotion() || typeof IntersectionObserver === 'undefined'
  })

  useEffect(() => {
    if (visible) return
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const el = ref.current
    if (!el) {
      setVisible(true)
      return
    }

    // Reveal immediately if already in or above the viewport on mount
    const rect = el.getBoundingClientRect()
    const vh = window.innerHeight || 900
    if (rect.top <= vh * 1.08) {
      setVisible(true)
      return
    }

    let settled = false
    const reveal = () => {
      if (!settled) {
        settled = true
        setVisible(true)
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting || e.boundingClientRect.top <= vh)) {
          reveal()
          observer.disconnect()
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 80px 0px' },
    )
    observer.observe(el)

    // Scroll + safety fallback so nothing can ever stay permanently hidden
    const onScroll = () => {
      const r = el.getBoundingClientRect()
      if (r.top <= (window.innerHeight || 900) * 1.15) {
        reveal()
        observer.disconnect()
        window.removeEventListener('scroll', onScroll)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    const fallbackTimer = window.setTimeout(reveal, 1600)

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.clearTimeout(fallbackTimer)
    }
  }, [visible])

  // Above-the-fold hero uses a pure CSS keyframe entrance (never stuck hidden at opacity 0)
  if (immediate) {
    return (
      <div
        style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}
        className={cn('hero-enter', `hero-enter-${variant}`, className)}
      >
        {children}
      </div>
    )
  }

  return (
    <div
      ref={ref}
      style={delayMs && !visible ? undefined : delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={cn('motion-reveal', `motion-${variant}`, visible && 'is-in', className)}
    >
      {children}
    </div>
  )
}

/* ---------------- ParallaxFrame ---------------- */
interface ParallaxFrameProps {
  children: React.ReactNode
  /** Clamped subtle travel in pixels (desktop). Disabled on mobile & reduced-motion. */
  offset?: number
  className?: string
}

/** Gentle clamped parallax that never pushes elements outside their section boundaries. */
export function ParallaxFrame({ children, offset = 14, className }: ParallaxFrameProps) {
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (prefersReducedMotion()) return
    const outer = outerRef.current
    const inner = innerRef.current
    if (!outer || !inner) return

    const clampedOffset = Math.min(18, Math.max(0, offset))
    let ticking = false

    const update = () => {
      ticking = false
      // Disable parallax on compact screens to prevent overlap & layout jitter
      if (window.innerWidth < 1024) {
        inner.style.transform = ''
        return
      }
      const rect = outer.getBoundingClientRect()
      const vh = window.innerHeight || 800
      const progress = Math.max(
        -1,
        Math.min(1, (vh / 2 - (rect.top + rect.height / 2)) / (vh / 2 + rect.height / 2)),
      )
      const y = progress * clampedOffset
      inner.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`
    }

    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      inner.style.transform = ''
    }
  }, [offset])

  return (
    <div ref={outerRef} className={className}>
      <div ref={innerRef}>{children}</div>
    </div>
  )
}

/* ---------------- AnimatedTicker ---------------- */
interface AnimatedTickerProps {
  items: string[]
  direction?: 'left' | 'right'
  className?: string
  separatorColor?: string
  speedClass?: string
}

export function AnimatedTicker({
  items,
  direction = 'left',
  className,
  separatorColor = '#FF9900',
  speedClass = 'animate-ticker-left',
}: AnimatedTickerProps) {
  const animClass = direction === 'right' ? 'animate-ticker-right' : speedClass
  return (
    <div className={cn('ticker-viewport overflow-hidden select-none', className)}>
      <div className={cn('flex w-max items-center', animClass)}>
        {[0, 1].map((dup) => (
          <div
            key={dup}
            aria-hidden={dup === 1 || undefined}
            className="flex items-center gap-8 pr-8 font-editorial text-xl uppercase tracking-wider sm:text-2xl"
          >
            {items.map((text) => (
              <span
                key={`${dup}-${text}`}
                className="inline-flex items-center gap-8 whitespace-nowrap"
              >
                <span>{text}</span>
                <span style={{ color: separatorColor }} aria-hidden="true">
                  ✦
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------------- OrganicSectionTransition ---------------- */
export type TransitionStyle = 'wave' | 'swoop' | 'scallop' | 'blob-edge'

export function OrganicSectionTransition({
  variant = 'wave',
  fill = '#164E41',
  flip = false,
  className,
}: {
  variant?: TransitionStyle
  fill?: string
  flip?: boolean
  className?: string
}) {
  const paths: Record<TransitionStyle, string> = {
    wave: 'M0,44 C260,86 480,2 720,44 C960,86 1180,4 1440,44 L1440,80 L0,80 Z',
    swoop: 'M0,68 C360,18 1080,18 1440,68 L1440,80 L0,80 Z',
    scallop:
      'M0,48 Q90,12 180,48 T360,48 T540,48 T720,48 T900,48 T1080,48 T1260,48 T1440,48 L1440,80 L0,80 Z',
    'blob-edge':
      'M0,58 C180,22 320,70 540,36 C760,4 940,64 1160,30 C1280,12 1370,34 1440,22 L1440,80 L0,80 Z',
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative z-0 block w-full overflow-hidden leading-none pointer-events-none',
        flip && 'rotate-180',
        className,
      )}
    >
      <svg
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        className="block h-10 w-full sm:h-14"
      >
        <path fill={fill} d={paths[variant]} />
      </svg>
    </div>
  )
}

/* ---------------- PawPrintTrail ---------------- */
export function PawPrintTrail({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setActive(true)
      return
    }
    const el = ref.current
    if (!el) return
    if (el.getBoundingClientRect().top <= (window.innerHeight || 900) * 1.1) {
      setActive(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setActive(true)
          observer.disconnect()
        }
      },
      { threshold: 0.05 },
    )
    observer.observe(el)
    const timer = window.setTimeout(() => setActive(true), 1400)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [])

  const steps = [
    { x: '8%', y: '56%', r: '18deg', d: '0ms' },
    { x: '26%', y: '30%', r: '32deg', d: '140ms' },
    { x: '46%', y: '58%', r: '22deg', d: '280ms' },
    { x: '66%', y: '26%', r: '30deg', d: '420ms' },
    { x: '86%', y: '52%', r: '14deg', d: '560ms' },
  ]

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn('pointer-events-none relative h-12 w-full overflow-hidden select-none', className)}
    >
      {steps.map((s, idx) => (
        <svg
          key={idx}
          viewBox="0 0 60 60"
          fill="#164E41"
          style={{
            left: s.x,
            top: s.y,
            transform: `translate(-50%, -50%) rotate(${s.r}) scale(${active ? 1 : 0.6})`,
            transitionDelay: s.d,
          }}
          className={cn(
            'paw-step absolute h-7 w-7 transition-all duration-500 ease-out sm:h-8 sm:w-8',
            active ? 'opacity-25' : 'opacity-0',
          )}
        >
          <ellipse cx="14" cy="22" rx="6" ry="8" transform="rotate(-18 14 22)" />
          <ellipse cx="26" cy="13" rx="5.5" ry="7.5" transform="rotate(-6 26 13)" />
          <ellipse cx="39" cy="14" rx="5.5" ry="7.5" transform="rotate(8 39 14)" />
          <ellipse cx="49" cy="23" rx="6" ry="8" transform="rotate(20 49 23)" />
          <path d="M16,38 C16,29 44,29 44,38 C44,47 38,52 30,50 C22,52 16,47 16,38 Z" />
        </svg>
      ))}
    </div>
  )
}

/* ---------------- QrScanDemo (Illustrative Only) ---------------- */
export function QrScanDemo({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-[#171717] bg-[#171717] p-2.5 text-[#F3EBD8] shadow-editorial-sm',
        className,
      )}
    >
      <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-[#FFD000]/70 bg-white">
        <QrCode className="h-9 w-9 text-[#171717]" />
        <span className="qr-scan-beam pointer-events-none absolute inset-x-0 h-1 bg-[#FFD000] shadow-[0_0_8px_#FFD000]" />
      </div>

      <div className="qr-scan-result min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#FFD000]" />
          <span className="truncate font-editorial text-sm leading-none text-[#FFD000]">
            MILO • FOUND
          </span>
        </div>
        <p className="truncate text-[9px] font-bold uppercase tracking-wider text-[#F3EBD8]/75">
          Browser ID • No app
        </p>
        <div className="flex items-center gap-1 pt-0.5 text-[9px] font-extrabold uppercase">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#164E41] px-2 py-0.5 text-[#F3EBD8]">
            <Phone className="h-2.5 w-2.5" />
            Call
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#0868C5] px-2 py-0.5 text-[#F3EBD8]">
            <MessageCircle className="h-2.5 w-2.5" />
            Msg
          </span>
        </div>
      </div>
    </div>
  )
}
