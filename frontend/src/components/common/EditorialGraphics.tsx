import { cn } from '@/lib/utils'

/** Large irregular organic blob for layering behind pet photography. */
export function OrganicBlob({
  className,
  fill = '#FFD000',
  variant = 'a',
}: {
  className?: string
  fill?: string
  variant?: 'a' | 'b' | 'c'
}) {
  const paths = {
    a: 'M433,286Q399,372,306,401Q213,430,136,374Q59,318,49,219Q39,120,127,67Q215,14,316,52Q417,90,442,190Q467,290,433,286Z',
    b: 'M417,301Q394,398,295,431Q196,464,113,395Q30,326,44,218Q58,110,147,57Q236,4,335,51Q434,98,437,201Q440,304,417,301Z',
    c: 'M437,269Q423,355,341,401Q259,447,165,421Q71,395,45,303Q19,211,76,127Q133,43,234,37Q335,31,393,108Q451,185,437,269Z',
  }
  return (
    <svg
      viewBox="0 0 480 480"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
    >
      <path d={paths[variant]} fill={fill} />
    </svg>
  )
}

/** Playful editorial starburst badge. */
export function StarburstBadge({
  children,
  className,
  bg = '#C91C18',
  text = '#F3EBD8',
}: {
  children: React.ReactNode
  className?: string
  bg?: string
  text?: string
}) {
  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center select-none',
        className,
      )}
    >
      <svg
        viewBox="0 0 120 120"
        aria-hidden="true"
        className="h-full w-full animate-spin-slow"
      >
        <path
          fill={bg}
          d="M60 4 L71 21 L91 16 L90 36 L110 42 L99 60 L110 78 L90 84 L91 104 L71 99 L60 116 L49 99 L29 104 L30 84 L10 78 L21 60 L10 42 L30 36 L29 16 L49 21 Z"
        />
      </svg>
      <span
        style={{ color: text }}
        className="absolute inset-0 flex flex-col items-center justify-center text-center font-editorial text-xs uppercase leading-none tracking-wide"
      >
        {children}
      </span>
    </div>
  )
}

/** Sticker-style tilted editorial pill label. */
export function StickerLabel({
  children,
  className,
  rotate = '-rotate-2',
}: {
  children: React.ReactNode
  className?: string
  rotate?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border-2 border-[#171717] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider shadow-editorial-sm',
        rotate,
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Playful minimalist paw print graphic. */
export function EditorialPaw({
  className,
  fill = '#171717',
}: {
  className?: string
  fill?: string
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
      fill={fill}
    >
      <ellipse cx="22" cy="36" rx="10" ry="13" transform="rotate(-18 22 36)" />
      <ellipse cx="42" cy="21" rx="9" ry="13" transform="rotate(-6 42 21)" />
      <ellipse cx="63" cy="22" rx="9" ry="13" transform="rotate(8 63 22)" />
      <ellipse cx="81" cy="38" rx="10" ry="13" transform="rotate(22 81 38)" />
      <path d="M27,63 C27,48 74,48 74,63 C74,77 65,86 50,83 C35,86 27,77 27,63 Z" />
    </svg>
  )
}

/** Wavy section divider for flowing between saturated colour fields. */
export function WaveDivider({
  className,
  fill = '#F3EBD8',
  flip = false,
}: {
  className?: string
  fill?: string
  flip?: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={cn('w-full overflow-hidden leading-none', flip && 'rotate-180', className)}
    >
      <svg
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        className="block h-10 w-full sm:h-14"
      >
        <path
          fill={fill}
          d="M0,40 C240,95 480,-15 720,40 C960,95 1200,-15 1440,40 L1440,80 L0,80 Z"
        />
      </svg>
    </div>
  )
}

/** Hand-drawn squiggle accent line. */
export function SquiggleAccent({
  className,
  stroke = '#C91C18',
}: {
  className?: string
  stroke?: string
}) {
  return (
    <svg
      viewBox="0 0 180 20"
      fill="none"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
    >
      <path
        d="M3 12 Q 20 2, 37 12 T 71 12 T 105 12 T 139 12 T 177 10"
        stroke={stroke}
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Playful hand-drawn curved arrow for editorial annotations. */
export function HandDrawnArrow({
  className,
  stroke = '#171717',
  flip = false,
}: {
  className?: string
  stroke?: string
  flip?: boolean
}) {
  return (
    <svg
      viewBox="0 0 96 54"
      fill="none"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', flip && '-scale-x-100', className)}
    >
      <path
        d="M6 12 C 30 6, 62 12, 82 40"
        stroke={stroke}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="1 0"
      />
      <path
        d="M66 37 L 83 42 L 82 24"
        stroke={stroke}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Crisp 4-point editorial sparkle star. */
export function SparkleStar({
  className,
  fill = '#FFD000',
}: {
  className?: string
  fill?: string
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
    >
      <path
        fill={fill}
        stroke="#171717"
        strokeWidth="2"
        d="M20 2 L24 16 L38 20 L24 24 L20 38 L16 24 L2 20 L16 16 Z"
      />
    </svg>
  )
}

/** Curved dashed trail line connecting narrative steps. */
export function DashedTrail({
  className,
  stroke = '#171717',
}: {
  className?: string
  stroke?: string
}) {
  return (
    <svg
      viewBox="0 0 120 40"
      fill="none"
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
    >
      <path
        d="M4 26 C 32 4, 88 38, 116 14"
        stroke={stroke}
        strokeWidth="2.5"
        strokeDasharray="6 6"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Translucent masking-tape corner accent for pinned magazine photos. */
export function TapeStrip({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'tape-strip pointer-events-none absolute z-20 block h-6 w-20 select-none',
        className,
      )}
    />
  )
}

/** Small tilted handwritten-style annotation note. */
export function HandwrittenNote({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'font-hand inline-block text-xl font-bold leading-none sm:text-2xl',
        className,
      )}
    >
      {children}
    </span>
  )
}
