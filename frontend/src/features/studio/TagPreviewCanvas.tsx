import type { TagShape } from '@/types/studio'

interface TagPreviewCanvasProps {
  shape: TagShape
  colourHex: string
  finish: string
  petName: string
  font: string
  decoration: string
  qrPlacement?: 'center' | 'bottom' | 'back'
  previewSide?: 'front' | 'back'
  ownerPhone?: string
  shortMessage?: string
  qrImageUrl?: string | null
  qrTokenMasked?: string | null
  dimensionsLabel?: string
  compact?: boolean
}

function getLuminance(hex: string): number {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return 0.5
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

const FONT_FAMILY_MAP: Record<string, string> = {
  Manrope: '"Manrope", sans-serif',
  Inter: '"Inter", sans-serif',
  'Plus Jakarta Sans': '"Inter", sans-serif',
  'Playfair Display': 'Georgia, "Times New Roman", serif',
}

const DECO_MAP: Record<string, string> = {
  none: '',
  paw: '🐾',
  heart: '♥',
  bone: '🦴',
  star: '★',
}

export function TagPreviewCanvas({
  shape,
  colourHex,
  finish,
  petName,
  font,
  decoration,
  qrPlacement = 'center',
  previewSide = 'front',
  ownerPhone,
  shortMessage,
  qrImageUrl,
  qrTokenMasked,
  dimensionsLabel,
  compact = false,
}: TagPreviewCanvasProps) {
  const isTransparent = finish.toLowerCase() === 'transparent'
  const isMetallic = ['metallic', 'brushed'].includes(finish.toLowerCase())
  const isGlossy = finish.toLowerCase() === 'glossy'
  const lum = getLuminance(colourHex)
  const ink = isTransparent ? '#164E41' : lum > 0.58 ? '#1D2421' : '#FFFFFF'
  const subInk = isTransparent ? '#3B5C50' : lum > 0.58 ? '#4A5550' : '#E5EDE9'
  const ringStroke = lum > 0.7 && !isTransparent ? '#9AA5A0' : 'rgba(255,255,255,0.28)'
  const fontFamily = FONT_FAMILY_MAP[font] || FONT_FAMILY_MAP.Manrope
  const displayName = (petName.trim() || 'YOUR PET').toUpperCase().slice(0, 18)
  const deco = DECO_MAP[decoration] || ''

  const gradId = `tag-grad-${shape}-${colourHex.replace('#', '')}-${finish.replace(/\s+/g, '')}`
  const glossId = `tag-gloss-${shape}`
  const shadowId = `tag-shadow-${shape}`

  const renderShapePath = () => {
    switch (shape) {
      case 'HEXAGON':
        return <polygon points="200,56 342,138 342,302 200,384 58,302 58,138" />
      case 'SHIELD':
        return (
          <path d="M200 54 L338 96 L338 228 C338 304 278 358 200 388 C122 358 62 304 62 228 L62 96 Z" />
        )
      case 'BONE':
        return (
          <path d="M98 122 C62 122 34 150 34 184 C34 202 43 218 57 228 C43 238 34 254 34 272 C34 306 62 334 98 334 C126 334 150 315 157 290 L243 290 C250 315 274 334 302 334 C338 334 366 306 366 272 C366 254 357 238 343 228 C357 218 366 202 366 184 C366 150 338 122 302 122 C274 122 250 141 243 166 L157 166 C150 141 126 122 98 122 Z" />
        )
      case 'PAW':
        return (
          <g>
            <ellipse cx="200" cy="252" rx="116" ry="96" />
            <circle cx="96" cy="152" r="37" />
            <circle cx="164" cy="98" r="39" />
            <circle cx="236" cy="98" r="39" />
            <circle cx="304" cy="152" r="37" />
          </g>
        )
      case 'MILITARY':
        return <rect x="64" y="102" width="272" height="236" rx="34" />
      case 'ROUND':
      default:
        return <circle cx="200" cy="220" r="164" />
    }
  }

  const showQrOnCurrentSide =
    qrPlacement !== 'back' || previewSide === 'back'
  const showNameOnCurrentSide =
    qrPlacement !== 'back' || previewSide === 'front'

  const holeY = shape === 'BONE' ? 186 : shape === 'PAW' ? 114 : shape === 'MILITARY' ? 124 : 84
  const nameY =
    qrPlacement === 'back' && previewSide === 'front'
      ? 230
      : qrPlacement === 'bottom'
        ? shape === 'BONE'
          ? 154
          : shape === 'PAW'
            ? 198
            : shape === 'MILITARY'
              ? 156
              : 146
        : shape === 'BONE'
          ? 152
          : shape === 'PAW'
            ? 202
            : shape === 'MILITARY'
              ? 160
              : 132
  const qrSize =
    qrPlacement === 'back'
      ? 156
      : shape === 'BONE'
        ? 104
        : shape === 'PAW'
          ? 114
          : 132
  const qrX = (400 - qrSize) / 2
  const qrY =
    qrPlacement === 'back'
      ? 150
      : qrPlacement === 'bottom'
        ? shape === 'BONE'
          ? 182
          : shape === 'PAW'
            ? 224
            : shape === 'MILITARY'
              ? 188
              : 184
        : shape === 'BONE'
          ? 174
          : shape === 'PAW'
            ? 210
            : shape === 'MILITARY'
              ? 174
              : 148

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 400 420"
        className={compact ? 'w-44 h-44 select-none' : 'w-full max-w-[380px] h-auto select-none'}
        role="img"
        aria-label={`Live preview of ${displayName} ${shape.toLowerCase()} ${finish.toLowerCase()} tag`}
      >
        <defs>
          <filter id={shadowId} x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#164E41" floodOpacity="0.18" />
          </filter>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colourHex} stopOpacity={isTransparent ? 0.42 : 1} />
            {isMetallic && (
              <stop offset="48%" stopColor="#FFFFFF" stopOpacity={lum > 0.5 ? 0.48 : 0.22} />
            )}
            <stop
              offset="100%"
              stopColor={colourHex}
              stopOpacity={isTransparent ? 0.65 : isMetallic ? 0.92 : 0.96}
            />
          </linearGradient>
          <linearGradient id={glossId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity={isGlossy ? 0.36 : 0.14} />
            <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Stainless split ring hardware */}
        <circle
          cx="200"
          cy={holeY - 34}
          r="30"
          fill="none"
          stroke="#9EA9A4"
          strokeWidth="6.5"
        />
        <circle
          cx="200"
          cy={holeY - 34}
          r="27"
          fill="none"
          stroke="#D7E0DC"
          strokeWidth="2"
        />

        {/* Tag body */}
        <g
          fill={`url(#${gradId})`}
          stroke={isTransparent ? '#9EB6AC' : ringStroke}
          strokeWidth="4"
          filter={`url(#${shadowId})`}
        >
          {renderShapePath()}
        </g>

        {/* Gloss / sheen highlight overlay */}
        {(isGlossy || isMetallic || isTransparent) && (
          <g fill={`url(#${glossId})`} pointerEvents="none">
            {renderShapePath()}
          </g>
        )}

        {/* Punch hole */}
        <circle cx="200" cy={holeY} r="10" fill="#F3EBD8" stroke="#8C9993" strokeWidth="2.5" />

        {/* Pet name */}
        {showNameOnCurrentSide && (
          <text
            x="200"
            y={nameY}
            textAnchor="middle"
            fill={ink}
            fontFamily={fontFamily}
            fontSize={
              qrPlacement === 'back' && previewSide === 'front'
                ? 30
                : shape === 'BONE'
                  ? 20
                  : 23
            }
            fontWeight="800"
            letterSpacing="0.06em"
          >
            {displayName}
          </text>
        )}

        {/* Crisp white QR panel preserving quiet zone */}
        {showQrOnCurrentSide && (
          <>
            <rect
              x={qrX - 6}
              y={qrY - 6}
              width={qrSize + 12}
              height={qrSize + 12}
              rx="12"
              fill="#FFFFFF"
              stroke="rgba(0,0,0,0.08)"
              strokeWidth="1.5"
            />

            {qrImageUrl ? (
              <image
                href={qrImageUrl}
                x={qrX}
                y={qrY}
                width={qrSize}
                height={qrSize}
                preserveAspectRatio="xMidYMid meet"
              />
            ) : (
              <g transform={`translate(${qrX + 8},${qrY + 8})`} fill="#164E41" opacity="0.22">
                <rect x="0" y="0" width="28" height="28" rx="4" />
                <rect x={qrSize - 44} y="0" width="28" height="28" rx="4" />
                <rect x="0" y={qrSize - 44} width="28" height="28" rx="4" />
                <rect x="38" y="38" width="28" height="28" rx="4" />
                <text
                  x={(qrSize - 16) / 2}
                  y={qrSize / 2 + 24}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#164E41"
                  opacity="1"
                >
                  QR PREVIEW
                </text>
              </g>
            )}
          </>
        )}

        {/* Optional phone & deco on front when QR is placed on the back */}
        {qrPlacement === 'back' && previewSide === 'front' && deco && (
          <text x="200" y={nameY + 34} textAnchor="middle" fill={ink} fontSize={compact ? 16 : 22}>
            {deco}
          </text>
        )}

        {/* Decorative element strictly outside QR quiet zone */}
        {showQrOnCurrentSide && deco && (
          <text
            x="200"
            y={qrY + qrSize + 24}
            textAnchor="middle"
            fill={ink}
            fontSize={compact ? 14 : 17}
          >
            {deco}
          </text>
        )}

        {/* Optional phone & short message */}
        {!compact && ownerPhone?.trim() && (
          <text
            x="200"
            y={
              showQrOnCurrentSide
                ? qrY + qrSize + (deco ? 46 : 30)
                : nameY + (deco ? 66 : 38)
            }
            textAnchor="middle"
            fill={subInk}
            fontFamily={fontFamily}
            fontSize="13"
            fontWeight="700"
          >
            {ownerPhone.trim()}
          </text>
        )}
        {!compact && shortMessage?.trim() && (
          <text
            x="200"
            y={
              showQrOnCurrentSide
                ? qrY + qrSize + (deco ? (ownerPhone?.trim() ? 64 : 46) : ownerPhone?.trim() ? 48 : 30)
                : nameY + (deco ? (ownerPhone?.trim() ? 86 : 64) : ownerPhone?.trim() ? 60 : 38)
            }
            textAnchor="middle"
            fill={subInk}
            fontFamily={fontFamily}
            fontSize="11"
            fontWeight="600"
          >
            {shortMessage.trim().slice(0, 26)}
          </text>
        )}
      </svg>

      {!compact && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-[#524E45]">
          {dimensionsLabel && <span>{dimensionsLabel}</span>}
          <span>•</span>
          <span>{finish} finish</span>
          {qrTokenMasked && (
            <>
              <span>•</span>
              <span className="font-mono text-[#164E41] font-semibold">
                Real QR {qrTokenMasked}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
