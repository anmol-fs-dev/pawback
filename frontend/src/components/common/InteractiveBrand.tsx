import { useEffect, useRef, useState } from 'react'
import { Flag, MessageCircle, Phone, QrCode, RotateCcw, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* ---------------- 1. SIGNATURE FEATURE: DIRECTION-AWARE TRAIL GENERATION ---------------- */
type PawSurface = 'cream' | 'green' | 'yellow' | 'red' | 'dark'
type ScrollDirection = 'down' | 'up' | 'idle'

interface GeneratedPrint {
  key: string
  stepIndex: number
  y: number
  xOffset: number
  rotate: number
  scale: number
  isLeft: boolean
  surface: PawSurface
}

interface TrailState {
  direction: ScrollDirection
  generation: number
  directionChangeY: number
  prints: GeneratedPrint[]
}

const PAW_SPAWN_DISTANCE_PX = 64
const PAW_DIRECTION_THRESHOLD_PX = 10
const PAW_MAX_PRINTS = 14
const PAW_TOP_PADDING = 46
const PAW_BOTTOM_PADDING = 52

const PAW_SURFACE_STYLE: Record<PawSurface, { fill: string; opacity: number }> = {
  cream: { fill: '#164E41', opacity: 0.42 },
  green: { fill: '#F3EBD8', opacity: 0.4 },
  yellow: { fill: '#171717', opacity: 0.34 },
  red: { fill: '#F3EBD8', opacity: 0.42 },
  dark: { fill: '#FFD000', opacity: 0.44 },
}

function isValidPawSurface(value: string | undefined): value is PawSurface {
  return (
    value === 'cream' ||
    value === 'green' ||
    value === 'yellow' ||
    value === 'red' ||
    value === 'dark'
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function DogPawSvg({ fill, className }: { fill: string; className?: string }) {
  return (
    <svg viewBox="0 0 60 60" fill={fill} className={className} aria-hidden="true">
      {/* Subtle natural asymmetry so horizontal flip reads as true left / right paws */}
      <ellipse cx="14" cy="24" rx="5.4" ry="7.4" transform="rotate(-22 14 24)" />
      <ellipse cx="25.5" cy="13.5" rx="5.3" ry="7.8" transform="rotate(-7 25.5 13.5)" />
      <ellipse cx="38.5" cy="14.5" rx="5.1" ry="7.5" transform="rotate(8 38.5 14.5)" />
      <ellipse cx="48.5" cy="25" rx="5.2" ry="7.1" transform="rotate(22 48.5 25)" />
      <path d="M17.5,39.5 C16.8,30.5 24,27.5 30.5,27.5 C37,27.5 44,31 43.2,40 C42.4,47.5 36.8,51.2 30.2,49.4 C23.6,51.4 18.2,47.2 17.5,39.5 Z" />
    </svg>
  )
}

function sampleSurfaceAtY(hostEl: HTMLElement, y: number): PawSurface {
  const hostRect = hostEl.getBoundingClientRect()
  const bands = hostEl.querySelectorAll<HTMLElement>('[data-paw-bg]')
  for (let i = 0; i < bands.length; i++) {
    const el = bands[i]
    const r = el.getBoundingClientRect()
    const top = r.top - hostRect.top
    const bottom = r.bottom - hostRect.top
    if (y >= top && y <= bottom) {
      const raw = el.dataset.pawBg
      return isValidPawSurface(raw) ? raw : 'cream'
    }
  }
  return 'cream'
}

/**
 * Scroll-driven direction-aware footprint trail placed strictly on the RIGHT margin.
 * - Initial state is empty (no permanent static trail).
 * - Scrolling DOWN progressively generates a bounded alternating downward trail.
 * - Changing direction immediately clears the old trail, increments generation, resets
 *   step order, and begins spawning a fresh trail oriented in the new direction.
 * - Stopping scroll leaves the current direction's prints until direction reverses.
 */
export function PawTrail() {
  const trailRef = useRef<HTMLDivElement>(null)
  const [trail, setTrail] = useState<TrailState>({
    direction: 'idle',
    generation: 0,
    directionChangeY: 0,
    prints: [],
  })

  const trackerRef = useRef({
    lastScrollY: 0,
    direction: 'idle' as ScrollDirection,
    accumDelta: 0,
    directionChangeY: 0,
    generation: 0,
    lastSpawnScrollY: 0,
    stepIndex: 0,
    prints: [] as GeneratedPrint[],
    rafId: null as number | null,
    rafPending: false,
  })

  useEffect(() => {
    const trailEl = trailRef.current
    const hostEl = trailEl?.parentElement
    if (!trailEl || !hostEl) return

    const getMaxScroll = () =>
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight)

    const getClampedScrollY = () => clamp(window.scrollY, 0, getMaxScroll())

    const tracker = trackerRef.current
    tracker.lastScrollY = getClampedScrollY()

    const createPrint = (
      generation: number,
      stepIndex: number,
      direction: 'down' | 'up',
      spawnScrollY: number,
    ): GeneratedPrint => {
      const hostRect = hostEl.getBoundingClientRect()
      const hostHeight = Math.max(hostEl.scrollHeight, hostRect.height, 1)
      const viewportH = window.innerHeight || 900
      const hostTopDoc = hostRect.top + window.scrollY
      const leadOffset = direction === 'down' ? viewportH * 0.52 : viewportH * 0.42
      const rawY = spawnScrollY + leadOffset - hostTopDoc
      const y = Math.round(clamp(rawY, PAW_TOP_PADDING, Math.max(PAW_TOP_PADDING, hostHeight - PAW_BOTTOM_PADDING)))

      const isLeft = stepIndex % 2 === 0
      const sway = Math.sin(stepIndex * 0.55) * 3.5
      const laneOffset = isLeft ? -11.5 : 11.5
      const xOffset = Number((sway + laneOffset).toFixed(1))

      // Toes point DOWN (191 / 169) when scrolling down, UP (-11 / +11) when scrolling up.
      const baseRot =
        direction === 'down' ? (isLeft ? 191 : 169) : isLeft ? -11 : 11
      const rotJitter = Math.cos(stepIndex * 1.47) * 3.5
      const rotate = Number((baseRot + rotJitter).toFixed(1))
      const scale = Number((0.96 + Math.sin(stepIndex * 1.21) * 0.05).toFixed(3))
      const surface = sampleSurfaceAtY(hostEl, y)

      return {
        key: `${generation}-${stepIndex}`,
        stepIndex,
        y,
        xOffset,
        rotate,
        scale,
        isLeft,
        surface,
      }
    }

    const commit = () => {
      setTrail({
        direction: tracker.direction,
        generation: tracker.generation,
        directionChangeY: tracker.directionChangeY,
        prints: tracker.prints,
      })
    }

    const processScroll = () => {
      tracker.rafPending = false
      tracker.rafId = null
      const currentY = getClampedScrollY()
      const delta = currentY - tracker.lastScrollY
      tracker.lastScrollY = currentY
      if (Math.abs(delta) < 0.5) return

      // Accumulate directional movement with hysteresis to ignore tiny trackpad jitter.
      if (
        tracker.accumDelta !== 0 &&
        Math.sign(delta) !== Math.sign(tracker.accumDelta)
      ) {
        tracker.accumDelta = delta
      } else {
        tracker.accumDelta += delta
      }

      let nextDirection: ScrollDirection = tracker.direction
      if (tracker.accumDelta >= PAW_DIRECTION_THRESHOLD_PX) {
        nextDirection = 'down'
      } else if (tracker.accumDelta <= -PAW_DIRECTION_THRESHOLD_PX) {
        nextDirection = 'up'
      } else if (tracker.direction === 'idle') {
        return
      }

      // Direction changed (or first movement from idle): clear old trail & start a fresh generation.
      if (nextDirection !== tracker.direction && nextDirection !== 'idle') {
        tracker.direction = nextDirection
        tracker.generation += 1
        tracker.directionChangeY = currentY
        tracker.stepIndex = 0
        tracker.prints = []

        const firstPrint = createPrint(
          tracker.generation,
          tracker.stepIndex,
          nextDirection,
          currentY,
        )
        tracker.stepIndex += 1
        tracker.lastSpawnScrollY = currentY
        tracker.prints = [firstPrint]
        commit()
        return
      }

      if (tracker.direction === 'idle') return

      const dir = tracker.direction
      const distance =
        dir === 'down'
          ? currentY - tracker.lastSpawnScrollY
          : tracker.lastSpawnScrollY - currentY

      if (distance < PAW_SPAWN_DISTANCE_PX) return

      const newCount = Math.floor(distance / PAW_SPAWN_DISTANCE_PX)
      const sign = dir === 'down' ? 1 : -1

      // Guard against huge instant scrollbar jumps spawning dozens of off-screen nodes.
      if (newCount > PAW_MAX_PRINTS) {
        tracker.lastSpawnScrollY = currentY - sign * PAW_MAX_PRINTS * PAW_SPAWN_DISTANCE_PX
      }

      const toSpawn = Math.min(newCount, PAW_MAX_PRINTS)
      const updated = [...tracker.prints]
      for (let i = 0; i < toSpawn; i++) {
        tracker.lastSpawnScrollY += sign * PAW_SPAWN_DISTANCE_PX
        updated.push(
          createPrint(
            tracker.generation,
            tracker.stepIndex,
            dir,
            tracker.lastSpawnScrollY,
          ),
        )
        tracker.stepIndex += 1
      }

      tracker.prints = updated.slice(-PAW_MAX_PRINTS)
      commit()
    }

    const onScroll = () => {
      if (!tracker.rafPending) {
        tracker.rafPending = true
        tracker.rafId = requestAnimationFrame(processScroll)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (tracker.rafId !== null) {
        cancelAnimationFrame(tracker.rafId)
        tracker.rafId = null
      }
      tracker.rafPending = false
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  return (
    <div
      ref={trailRef}
      data-testid="paw-trail"
      data-scroll-direction={trail.direction}
      data-trail-generation={String(trail.generation)}
      data-print-count={String(trail.prints.length)}
      data-last-direction-change-y={String(Math.round(trail.directionChangeY))}
      aria-hidden="true"
      className="paw-trail pointer-events-none absolute inset-y-0 right-0.5 z-10 w-[26px] overflow-hidden select-none min-[1380px]:right-[max(0.5rem,calc((100%-80rem)/2-4.25rem))] min-[1380px]:z-20 min-[1380px]:w-[56px]"
    >
      {trail.prints.map((p) => {
        const visual = PAW_SURFACE_STYLE[p.surface]
        return (
          <div
            key={p.key}
            data-paw-step={String(p.stepIndex)}
            data-paw-generation={String(trail.generation)}
            data-paw-side={p.isLeft ? 'left' : 'right'}
            data-paw-direction={trail.direction}
            data-paw-surface={p.surface}
            data-paw-y={String(p.y)}
            style={{
              top: `${p.y}px`,
              left: '50%',
              transform: `translate(calc(-50% + ${p.xOffset}px * var(--paw-lane-scale, 1)), -50%) rotate(${p.rotate}deg) scaleX(${p.isLeft ? 1 : -1}) scale(${p.scale})`,
              ['--paw-opacity' as string]: String(visual.opacity),
            }}
            className="paw-trail-print absolute h-[18px] w-[18px] min-[1380px]:h-7 min-[1380px]:w-7"
          >
            <div className="paw-print-enter h-full w-full">
              <DogPawSvg fill={visual.fill} className="h-full w-full" />
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ---------------- 2. FLOATING PET STICKERS ---------------- */
export type StickerKind = 'bone' | 'tennis' | 'collar' | 'heart'

export function FloatingSticker({
  kind,
  className,
  float = true,
  label,
}: {
  kind: StickerKind
  className?: string
  float?: boolean
  label?: string
}) {
  return (
    <span
      aria-hidden="true"
      title={label}
      className={cn(
        'floating-sticker inline-flex items-center justify-center select-none transition-transform duration-300 hover:scale-110 hover:rotate-12',
        float && 'animate-float-slow',
        className,
      )}
    >
      {kind === 'bone' && (
        <svg viewBox="0 0 80 42" className="h-full w-full">
          <path
            d="M16 14 a9 9 0 1 1 8-12 h32 a9 9 0 1 1 8 12 v14 a9 9 0 1 1 -8 12 H24 a9 9 0 1 1 -8-12 Z"
            fill="#FFFDF7"
            stroke="#171717"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {kind === 'tennis' && (
        <svg viewBox="0 0 56 56" className="h-full w-full">
          <circle cx="28" cy="28" r="24" fill="#D4F03C" stroke="#171717" strokeWidth="3.5" />
          <path
            d="M10 14 Q 26 28, 10 42"
            fill="none"
            stroke="#FFFDF7"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M46 14 Q 30 28, 46 42"
            fill="none"
            stroke="#FFFDF7"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      )}
      {kind === 'collar' && (
        <svg viewBox="0 0 72 56" className="h-full w-full">
          <rect
            x="6"
            y="10"
            width="60"
            height="16"
            rx="8"
            fill="#0868C5"
            stroke="#171717"
            strokeWidth="3.5"
          />
          <rect x="29" y="8" width="14" height="20" rx="3" fill="#FFD000" stroke="#171717" strokeWidth="3" />
          <circle cx="36" cy="40" r="10" fill="#FFD000" stroke="#171717" strokeWidth="3.5" />
          <circle cx="36" cy="40" r="3" fill="#171717" />
        </svg>
      )}
      {kind === 'heart' && (
        <svg viewBox="0 0 56 52" className="h-full w-full">
          <path
            d="M28 47 C28 47 6 33 6 18 C6 10 12 5 19 5 C24 5 27 8 28 11 C29 8 32 5 37 5 C44 5 50 10 50 18 C50 33 28 47 28 47 Z"
            fill="#C91C18"
            stroke="#171717"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  )
}

/* ---------------- 3. PLAYFUL PET MASCOT (MINIMAL EDITORIAL SVG) ---------------- */
export function PetMascot({
  className,
  mood = 'peek',
}: {
  className?: string
  mood?: 'peek' | 'wink'
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pet-mascot group inline-block select-none transition-transform duration-300 hover:-translate-y-1',
        className,
      )}
    >
      <svg viewBox="0 0 110 104" className="h-full w-full overflow-visible">
        {/* Floppy left & right ears */}
        <path
          d="M24 38 C10 22, 6 52, 22 64 Z"
          fill="#C9731A"
          stroke="#171717"
          strokeWidth="3.5"
          strokeLinejoin="round"
          className="mascot-ear-left"
        />
        <path
          d="M86 38 C100 22, 104 52, 88 64 Z"
          fill="#C9731A"
          stroke="#171717"
          strokeWidth="3.5"
          strokeLinejoin="round"
          className="mascot-ear-right"
        />
        {/* Head */}
        <ellipse
          cx="55"
          cy="50"
          rx="32"
          ry="29"
          fill="#FF9900"
          stroke="#171717"
          strokeWidth="3.5"
        />
        {/* Cream snout */}
        <ellipse cx="55" cy="59" rx="16" ry="12" fill="#F3EBD8" />
        {/* Eyes */}
        <circle cx="43" cy="44" r="4" fill="#171717" />
        {mood === 'wink' ? (
          <path
            d="M62 44 Q 67 39, 72 44"
            fill="none"
            stroke="#171717"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        ) : (
          <circle cx="67" cy="44" r="4" fill="#171717" />
        )}
        {/* Nose & smile */}
        <ellipse cx="55" cy="55" rx="6" ry="4.5" fill="#171717" />
        <path
          d="M48 63 Q 55 70, 62 63"
          fill="none"
          stroke="#171717"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Little collar & dangling Pawback tag */}
        <path
          d="M28 77 Q 55 88, 82 77"
          fill="none"
          stroke="#164E41"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <circle
          cx="55"
          cy="90"
          r="9"
          fill="#FFD000"
          stroke="#171717"
          strokeWidth="3"
          className="mascot-tag"
        />
        <circle cx="55" cy="90" r="2.2" fill="#171717" />
      </svg>
    </span>
  )
}

/* ---------------- 4. ROLLING TENNIS BALL SURPRISE ---------------- */
export function RollingTennisBall({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [rolled, setRolled] = useState(false)

  useEffect(() => {
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setRolled(true)
      return
    }
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setRolled(true)
          obs.disconnect()
        }
      },
      { threshold: 0.1 },
    )
    obs.observe(el)
    const fallback = window.setTimeout(() => setRolled(true), 1600)
    return () => {
      obs.disconnect()
      window.clearTimeout(fallback)
    }
  }, [])

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none transition-transform duration-1000 ease-out',
        rolled ? 'translate-x-0 rotate-[360deg] opacity-100' : '-translate-x-10 rotate-0 opacity-0',
        className,
      )}
    >
      <FloatingSticker kind="tennis" float={false} className="h-10 w-10 sm:h-12 sm:w-12" />
    </div>
  )
}

/* ---------------- 5. INTERACTIVE QR RECOVERY DEMO (ILLUSTRATIVE ONLY) ---------------- */
export function InteractiveQrDemo({ className }: { className?: string }) {
  const [phase, setPhase] = useState<'idle' | 'scanning' | 'revealed'>('idle')
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [])

  const triggerScan = () => {
    if (phase === 'scanning') return
    if (prefersReducedMotion()) {
      setPhase(phase === 'revealed' ? 'idle' : 'revealed')
      return
    }
    if (phase === 'revealed') {
      setPhase('idle')
      return
    }
    setPhase('scanning')
    timerRef.current = window.setTimeout(() => {
      setPhase('revealed')
    }, 950)
  }

  return (
    <div
      className={cn(
        'flex w-full max-w-2xl flex-col items-center gap-5 rounded-3xl border-2 border-[#171717] bg-[#FFFDF7] p-5 shadow-editorial sm:flex-row sm:px-6 sm:py-5',
        className,
      )}
    >
      {/* Left Interactive QR Visual */}
      <button
        type="button"
        onClick={triggerScan}
        aria-label={
          phase === 'revealed'
            ? 'Reset illustrative QR scan demo'
            : 'Simulate scanning a sample Pawback QR tag'
        }
        className="group relative flex h-24 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border-2 border-[#171717] bg-white transition-transform duration-150 hover:scale-105 active:scale-95"
      >
        <QrCode className="h-16 w-16 text-[#171717]" aria-hidden="true" />
        {/* Viewfinder corners */}
        <span className="absolute left-1.5 top-1.5 h-3 w-3 border-l-[3px] border-t-[3px] border-[#0868C5]" />
        <span className="absolute right-1.5 top-1.5 h-3 w-3 border-r-[3px] border-t-[3px] border-[#0868C5]" />
        <span className="absolute bottom-1.5 left-1.5 h-3 w-3 border-b-[3px] border-l-[3px] border-[#0868C5]" />
        <span className="absolute bottom-1.5 right-1.5 h-3 w-3 border-b-[3px] border-r-[3px] border-[#0868C5]" />

        {phase === 'scanning' && (
          <span className="qr-demo-active-beam pointer-events-none absolute inset-x-0 h-1.5 bg-[#FFD000] shadow-[0_0_12px_#FFD000]" />
        )}
      </button>

      {/* Right Interactive State Panel */}
      <div className="min-w-0 flex-1 text-center sm:text-left">
        {phase === 'idle' && (
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#0868C5]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Interactive Sample Demo
            </p>
            <p className="font-editorial text-2xl uppercase leading-none text-[#171717]">
              Tap the QR to see what finders see.
            </p>
            <p className="text-xs font-medium text-[#524E45]">
              Illustrative preview only — opens in a normal phone browser with no app required.
            </p>
          </div>
        )}

        {phase === 'scanning' && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#FF9900]">
              Scanning sample tag…
            </p>
            <p className="font-editorial text-2xl uppercase leading-none text-[#171717]">
              Opening browser profile…
            </p>
            <div className="mx-auto mt-2 h-2 w-40 overflow-hidden rounded-full border border-[#171717] bg-[#F3EBD8] sm:mx-0">
              <div className="qr-progress-fill h-full bg-[#FFD000]" />
            </div>
          </div>
        )}

        {phase === 'revealed' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="rounded-full border border-[#171717] bg-[#C91C18] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#F3EBD8]">
                Sample • Missing
              </span>
              <span className="font-editorial text-2xl leading-none text-[#171717]">
                MILO (Indie Dog)
              </span>
            </div>
            <p className="text-xs font-medium text-[#524E45]">
              Shy around loud noises. Owner-permitted contact buttons appear immediately:
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5 sm:justify-start">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#171717] bg-[#164E41] px-2.5 py-1 text-[10px] font-extrabold uppercase text-[#F3EBD8]">
                <Phone className="h-3 w-3" aria-hidden="true" />
                Call
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#171717] bg-[#0868C5] px-2.5 py-1 text-[10px] font-extrabold uppercase text-[#F3EBD8]">
                <MessageCircle className="h-3 w-3" aria-hidden="true" />
                WhatsApp
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#171717] bg-[#FFD000] px-2.5 py-1 text-[10px] font-extrabold uppercase text-[#171717]">
                <Flag className="h-3 w-3" aria-hidden="true" />
                Found Report
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Action Button */}
      <button
        type="button"
        onClick={triggerScan}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#171717] bg-[#FFD000] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#171717] shadow-editorial-sm transition-all duration-150 hover:bg-[#FF9900] active:scale-95"
      >
        {phase === 'revealed' ? (
          <>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Scan Again
          </>
        ) : (
          <>
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            Try Scan
          </>
        )}
      </button>
    </div>
  )
}
