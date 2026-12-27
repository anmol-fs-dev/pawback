import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  MoreHorizontal,
  PackageCheck,
  Palette,
  Printer,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react'
import { Alert, Badge, Button, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { petsApi } from '@/features/pets/petsApi'
import { qrApi, triggerBlobDownload } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'
import { formatDateTime } from '@/lib/utils'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import type { QRTag, QRTagStatus } from '@/types/qr'
import type { Order, TagShape } from '@/types/studio'

const qrStatusVariant: Record<QRTagStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  UNCLAIMED: 'warning',
  ACTIVE: 'success',
  INACTIVE: 'warning',
  SUSPENDED: 'warning',
  REVOKED: 'danger',
  REPLACED: 'neutral',
  RETIRED: 'neutral',
}

/** Fetches the real QR PNG blob once per tagId; never alters the underlying QR image. */
function useQrBlobUrl(tagId: string | null) {
  const [src, setSrc] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!tagId) {
      setSrc(null)
      setFailed(false)
      return
    }
    let active = true
    let objectUrl: string | null = null
    setFailed(false)
    qrApi
      .fetchBlob(tagId, 'png')
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setSrc(objectUrl)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [tagId])

  return { src, failed }
}

/** Small, visually subdued QR thumbnail so the physical tag remains the card focal point. */
function SubduedQrThumb({
  tagId,
  petName,
  onReveal,
}: {
  tagId: string
  petName: string
  onReveal: () => void
}) {
  const { src, failed } = useQrBlobUrl(tagId)

  return (
    <button
      type="button"
      onClick={onReveal}
      aria-label={`View full QR code for ${petName}`}
      className="group relative flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-[#171717]/30 bg-white transition-colors hover:border-[#171717]"
    >
      {failed ? (
        <QrCode className="h-6 w-6 text-[#524E45]/50" aria-hidden="true" />
      ) : src ? (
        <img
          src={src}
          alt={`QR identity thumbnail for ${petName}`}
          className="h-full w-full scale-105 object-contain p-1 opacity-70 blur-[3px] transition-opacity group-hover:opacity-90"
        />
      ) : (
        <QrCode className="h-6 w-6 animate-pulse text-[#164E41]/30" aria-hidden="true" />
      )}
      <span className="absolute inset-0 flex items-center justify-center bg-[#171717]/10 opacity-0 transition-opacity group-hover:opacity-100">
        <Eye className="h-4 w-4 text-[#171717]" aria-hidden="true" />
      </span>
    </button>
  )
}

/** Modal revealing the full, sharp, unaltered QR code for explicit viewing/downloading. */
function ViewQrModal({
  tag,
  petName,
  onClose,
  onDownload,
  onCopy,
  copied,
}: {
  tag: QRTag
  petName: string
  onClose: () => void
  onDownload: (kind: 'png' | 'svg' | 'artwork') => void
  onCopy: () => void
  copied: boolean
}) {
  const { src, failed } = useQrBlobUrl(tag.id)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`QR identity for ${petName}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#171717]/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <Card
        className="w-full max-w-md space-y-5 bg-[#FFFDF7] p-6 shadow-editorial-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#0868C5]">
              Digital QR Identity
            </p>
            <h2 className="font-editorial text-2xl uppercase text-[#171717]">
              {tag.label || `${petName}'s Tag`}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-[#524E45]">
              ID {tag.masked_token} • {tag.status}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close QR preview"
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-[#171717] bg-[#F3EBD8] text-[#171717] hover:bg-[#FFD000]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-center rounded-2xl border-2 border-[#171717] bg-white p-5">
          {failed ? (
            <p className="py-12 text-xs font-medium text-[#524E45]">
              QR preview unavailable right now.
            </p>
          ) : src ? (
            <img
              src={src}
              alt={`Full scannable QR code for ${petName}`}
              className="h-56 w-56 object-contain"
            />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center">
              <QrCode className="h-12 w-12 animate-pulse text-[#164E41]/30" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-xl border-2 border-[#171717]/20 bg-[#F3EBD8] px-3 py-2 text-xs">
          <code className="flex-1 truncate font-mono text-[#171717]">{tag.public_url}</code>
          <Button variant="ghost" size="sm" onClick={onCopy}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#164E41]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => onDownload('png')}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PNG
          </Button>
          <Button variant="outline" size="sm" onClick={() => onDownload('svg')}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download SVG
          </Button>
          <Button variant="outline" size="sm" onClick={() => onDownload('artwork')}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print Artwork
          </Button>
          <a href={tag.public_url} target="_blank" rel="noopener noreferrer">
            <Button variant="ghost" size="sm" type="button">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Profile
            </Button>
          </a>
        </div>
      </Card>
    </div>
  )
}

/** Tasteful neutral placeholder when a QR identity has no saved physical tag design yet. */
function PhysicalTagPlaceholder({ petName }: { petName: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#171717]/25 bg-[#F3EBD8] px-5 py-6 text-center">
      <div className="opacity-70 grayscale-[0.35]">
        <TagPreviewCanvas
          compact
          shape="ROUND"
          colourHex="#E8DEC5"
          finish="Matte"
          petName={petName}
          font="DM Sans"
          decoration="paw"
        />
      </div>
      <p className="mt-3 text-xs font-extrabold uppercase tracking-wider text-[#171717]">
        No physical design yet
      </p>
      <p className="mt-1 max-w-[200px] text-[11px] font-medium leading-snug text-[#524E45]">
        This QR identity is ready to pair with a personalised collar tag.
      </p>
    </div>
  )
}

/** Compact More Actions menu keeping secondary QR operations uncluttered. */
function MoreActionsMenu({
  isActive,
  isArchived,
  onDownload,
  onReplace,
  onRevoke,
}: {
  isActive: boolean
  isArchived: boolean
  onDownload: (kind: 'png' | 'svg' | 'artwork') => void
  onReplace: () => void
  onRevoke: () => void
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div className="relative" ref={containerRef}>
      <Button
        variant="ghost"
        size="sm"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        More Actions
      </Button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 bottom-full z-20 mb-2 w-52 overflow-hidden rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] p-1.5 shadow-editorial sm:bottom-auto sm:top-full sm:mb-0 sm:mt-2"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onDownload('png')
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#171717] hover:bg-[#F3EBD8]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PNG
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onDownload('svg')
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#171717] hover:bg-[#F3EBD8]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download SVG
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onDownload('artwork')
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#171717] hover:bg-[#F3EBD8]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print Artwork
          </button>

          {isActive && !isArchived && (
            <>
              <div className="my-1 border-t border-[#171717]/15" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onReplace()
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#171717] hover:bg-[#FFF0CC]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Replace QR
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onRevoke()
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold text-[#C91C18] hover:bg-[#FCE5E4]"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Revoke QR
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export function QrManagementPage() {
  const params = useParams<{ id?: string; petId?: string }>()
  const petId = params.petId || params.id || ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<string | null>(null)
  const [confirmReplaceId, setConfirmReplaceId] = useState<string | null>(null)
  const [orderingId, setOrderingId] = useState<string | null>(null)
  const [viewingTag, setViewingTag] = useState<QRTag | null>(null)

  const { data: pet, isLoading: petLoading } = useQuery({
    queryKey: ['pet', petId],
    queryFn: () => petsApi.get(petId),
    enabled: Boolean(petId),
  })

  const {
    data: tags,
    isLoading: tagsLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['pet-qr-tags', petId],
    queryFn: () => qrApi.listForPet(petId),
    enabled: Boolean(petId),
  })

  // Optional real order lookup so ordered tags reflect real backend status without inventing state
  const { data: orders } = useQuery({
    queryKey: ['orders'],
    queryFn: () => studioApi.listOrders(),
    staleTime: 60_000,
    retry: 0,
  })

  const orderByTagId = useMemo(() => {
    const map = new Map<string, Order>()
    for (const order of orders ?? []) {
      for (const item of order.items) {
        if (item.qr_tag_id && !map.has(item.qr_tag_id)) {
          map.set(item.qr_tag_id, order)
        }
      }
    }
    return map
  }, [orders])

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['pet-qr-tags', petId] })
    queryClient.invalidateQueries({ queryKey: ['pets'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const deactivateMutation = useMutation({
    mutationFn: (tagId: string) => qrApi.deactivate(tagId),
    onSuccess: () => {
      setConfirmDeactivateId(null)
      setErrorMsg(null)
      setFeedback('QR identity revoked. Scans of the old URL no longer expose your pet profile.')
      invalidateAll()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to revoke QR.'),
  })

  const replaceMutation = useMutation({
    mutationFn: (tagId: string) => qrApi.replace(tagId, { activate_immediately: true }),
    onSuccess: () => {
      setConfirmReplaceId(null)
      setErrorMsg(null)
      setFeedback('Replacement QR activated and previous tag moved to past tags.')
      invalidateAll()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to replace QR.'),
  })

  const handleCopy = async (tag: QRTag) => {
    try {
      await navigator.clipboard.writeText(tag.public_url)
      setCopiedId(tag.id)
      setTimeout(() => setCopiedId(null), 1800)
    } catch {
      setErrorMsg('Could not copy URL automatically.')
    }
  }

  const handleDownload = async (tag: QRTag, kind: 'png' | 'svg' | 'artwork') => {
    try {
      setErrorMsg(null)
      const blob = await qrApi.fetchBlob(tag.id, kind)
      const safePet = (pet?.name || 'pet').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pet'
      const ext = kind === 'svg' ? 'svg' : 'png'
      const prefix = kind === 'artwork' ? 'pawback-tag-artwork' : 'pawback-qr'
      triggerBlobDownload(blob, `${prefix}-${safePet}-${tag.public_token.slice(-6)}.${ext}`)
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Download failed.')
    }
  }

  const handleOrderTag = async (tag: QRTag) => {
    if (!tag.latest_design) return
    setOrderingId(tag.id)
    setErrorMsg(null)
    try {
      await studioApi.addToCart(tag.latest_design.customization_id, 1)
      queryClient.invalidateQueries({ queryKey: ['cart'] })
      navigate('/cart')
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to add tag to cart.')
    } finally {
      setOrderingId(null)
    }
  }

  if (petLoading || tagsLoading) return <LoadingState label="Loading tags…" />
  if (isError || !pet) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Could not load tags.'}
        onRetry={() => refetch()}
      />
    )
  }

  const isArchived = pet.status === 'ARCHIVED'
  const createWizardUrl = `/dashboard/pets/${pet.id}/qr-tags/create`

  const activeTags = (tags ?? []).filter((t) => t.status === 'ACTIVE' || t.status === 'INACTIVE')
  const pastTags = (tags ?? []).filter((t) => t.status === 'REVOKED' || t.status === 'REPLACED')

  const renderTagCard = (tag: QRTag) => {
    const isActive = tag.status === 'ACTIVE'
    const isHistorical = tag.status === 'REVOKED' || tag.status === 'REPLACED'
    const design = tag.latest_design
    const matchedOrder = orderByTagId.get(tag.id) ?? null
    const isOrdered = Boolean(
      matchedOrder && matchedOrder.status !== 'CANCELLED' && matchedOrder.status !== 'REFUNDED',
    )

    return (
      <Card
        key={tag.id}
        className={`overflow-hidden p-5 sm:p-6 ${
          isHistorical ? 'bg-[#F3EBD8]/70 opacity-85' : 'bg-[#FFFDF7] shadow-editorial'
        }`}
      >
        <div className="grid gap-6 md:grid-cols-12 md:items-center">
          {/* 1. Primary Focal Point: Physical Tag Design Preview */}
          <div className="md:col-span-5 lg:col-span-4">
            {design ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-[#171717]/15 bg-[#F3EBD8] px-4 py-6">
                <TagPreviewCanvas
                  shape={design.shape as TagShape}
                  colourHex={design.colour_hex}
                  finish={design.finish}
                  petName={design.pet_name_display || pet.name}
                  font={design.font}
                  decoration={design.decoration}
                  qrPlacement={design.qr_placement}
                  qrTokenMasked={tag.masked_token}
                />
                <p className="mt-2 text-xs font-extrabold uppercase tracking-wider text-[#164E41]">
                  {design.design_name}
                </p>
              </div>
            ) : (
              <PhysicalTagPlaceholder petName={pet.name} />
            )}
          </div>

          {/* 2–6. Info, Attributes, QR Status, Primary Physical CTA & Compact Secondary Actions */}
          <div className="flex min-w-0 flex-col gap-4 md:col-span-7 lg:col-span-8">
            {/* Header & state badges */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-editorial text-2xl uppercase leading-none text-[#171717]">
                    {tag.label || `${pet.name}'s Tag`}
                  </h3>
                  <Badge variant={qrStatusVariant[tag.status]}>{tag.status}</Badge>
                  {isOrdered && matchedOrder && (
                    <Badge variant="default" className="inline-flex items-center gap-1">
                      <PackageCheck className="h-3 w-3" aria-hidden="true" />
                      Ordered • {matchedOrder.order_number}
                    </Badge>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-medium text-[#524E45]">
                  For <strong className="text-[#171717]">{pet.name}</strong> • Created{' '}
                  {formatDateTime(tag.created_at)}
                  {tag.revoked_at ? ` • Revoked ${formatDateTime(tag.revoked_at)}` : ''}
                </p>
              </div>

              {design && !isHistorical && (
                <span className="font-editorial text-2xl leading-none text-[#164E41]">
                  {formatINR(design.unit_price_paise)}
                </span>
              )}
            </div>

            {/* Design attributes (compact & product-oriented) */}
            {design && (
              <dl className="grid grid-cols-2 gap-2 rounded-2xl border-2 border-[#171717]/10 bg-[#F3EBD8]/70 p-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-wider text-[#524E45]">
                    Material
                  </dt>
                  <dd className="truncate font-bold text-[#171717]">{design.product_name}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-wider text-[#524E45]">
                    Colour
                  </dt>
                  <dd className="flex items-center gap-1.5 font-bold text-[#171717]">
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-[#171717]"
                      style={{ backgroundColor: design.colour_hex }}
                    />
                    <span className="truncate">{design.colour}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-wider text-[#524E45]">
                    Finish
                  </dt>
                  <dd className="truncate font-bold text-[#171717]">{design.finish}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-extrabold uppercase tracking-wider text-[#524E45]">
                    Design Ref
                  </dt>
                  <dd className="truncate font-mono font-bold text-[#171717]">
                    {design.customization_id.slice(0, 8)}
                  </dd>
                </div>
              </dl>
            )}

            {/* Subdued QR identity strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#171717]/15 bg-[#F3EBD8]/50 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <SubduedQrThumb
                  tagId={tag.id}
                  petName={pet.name}
                  onReveal={() => setViewingTag(tag)}
                />
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#524E45]">
                    Linked QR Identity
                  </p>
                  <p className="font-mono text-xs font-bold text-[#171717]">
                    ID {tag.masked_token}
                  </p>
                  {matchedOrder && isOrdered && (
                    <p className="text-[11px] font-medium text-[#164E41]">
                      Order status: {matchedOrder.status}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button variant="outline" size="sm" onClick={() => setViewingTag(tag)}>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  View QR
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleCopy(tag)}>
                  {copiedId === tag.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#164E41]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Public URL
                    </>
                  )}
                </Button>
                <a href={tag.public_url} target="_blank" rel="noopener noreferrer">
                  <Button variant="ghost" size="sm" type="button">
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Public Profile
                  </Button>
                </a>
              </div>
            </div>

            {/* Primary Physical Tag CTA + Secondary Edit + More Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2.5">
                {isActive && !isArchived && !design && (
                  <Link to={`${createWizardUrl}?tagId=${tag.id}`}>
                    <Button>
                      <Palette className="h-4 w-4" aria-hidden="true" />
                      Design a Physical Tag
                    </Button>
                  </Link>
                )}

                {isActive && !isArchived && design && !isOrdered && (
                  <>
                    <Button
                      isLoading={orderingId === tag.id}
                      onClick={() => void handleOrderTag(tag)}
                    >
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                      Get This Tag Made
                    </Button>
                    <Link to={`${createWizardUrl}?tagId=${tag.id}`}>
                      <Button variant="outline">
                        <Palette className="h-4 w-4" aria-hidden="true" />
                        Edit Tag Design
                      </Button>
                    </Link>
                  </>
                )}

                {isActive && !isArchived && design && isOrdered && matchedOrder && (
                  <>
                    <Link to="/dashboard/orders">
                      <Button variant="secondary">
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                        View Order ({matchedOrder.order_number})
                      </Button>
                    </Link>
                    <Link to={`${createWizardUrl}?tagId=${tag.id}`}>
                      <Button variant="outline">
                        <Palette className="h-4 w-4" aria-hidden="true" />
                        Edit Tag Design
                      </Button>
                    </Link>
                  </>
                )}

                {isHistorical && (
                  <span className="text-xs font-medium text-[#524E45]">
                    {tag.status === 'REPLACED'
                      ? 'Replaced by a newer active QR identity.'
                      : 'Revoked — no longer displays your pet profile.'}
                  </span>
                )}
              </div>

              <MoreActionsMenu
                isActive={isActive}
                isArchived={isArchived}
                onDownload={(kind) => void handleDownload(tag, kind)}
                onReplace={() => {
                  setConfirmDeactivateId(null)
                  setConfirmReplaceId(tag.id)
                }}
                onRevoke={() => {
                  setConfirmReplaceId(null)
                  setConfirmDeactivateId(tag.id)
                }}
              />
            </div>

            {/* Destructive Confirmation Dialogs */}
            {confirmReplaceId === tag.id && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#FF9900] bg-[#FFF0CC] p-3.5 text-sm">
                <span className="text-[#171717]">
                  Issue a new QR identity and mark this one <strong>REPLACED</strong>? The old URL
                  stops working immediately.
                </span>
                <Button
                  size="sm"
                  isLoading={replaceMutation.isPending}
                  onClick={() => replaceMutation.mutate(tag.id)}
                >
                  Confirm Replace
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmReplaceId(null)}>
                  Cancel
                </Button>
              </div>
            )}

            {confirmDeactivateId === tag.id && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#C91C18] bg-[#FCE5E4] p-3.5 text-sm">
                <span className="text-[#171717]">
                  Permanently revoke this QR identity? Scanners will see an inactive-tag notice.
                </span>
                <Button
                  variant="danger"
                  size="sm"
                  isLoading={deactivateMutation.isPending}
                  onClick={() => deactivateMutation.mutate(tag.id)}
                >
                  Confirm Revoke
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDeactivateId(null)}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link
            to={`/dashboard/pets/${pet.id}`}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#524E45] hover:text-[#164E41]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to {pet.name}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="font-editorial text-3xl uppercase leading-none text-[#171717] sm:text-4xl">
              {pet.name}&apos;s Tags
            </h1>
            <Badge className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Tag Design Studio
            </Badge>
          </div>
          <p className="mt-1.5 max-w-xl text-sm font-medium text-[#524E45]">
            Manage {pet.name}&apos;s personalised collar tags. Updating profile details keeps every
            active QR identity working without replacing the physical tag.
          </p>
        </div>

        {!isArchived && (
          <Link to={createWizardUrl} className="shrink-0">
            <Button>
              <Palette className="h-4 w-4" aria-hidden="true" />
              Design a Physical Tag
            </Button>
          </Link>
        )}
      </div>

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {/* Empty State */}
      {activeTags.length === 0 && pastTags.length === 0 && (
        <EmptyState
          title="Your Pet's Tags"
          description={`Start by choosing a style and personalising a collar tag for ${pet.name}.`}
          action={
            !isArchived ? (
              <Link to={createWizardUrl}>
                <Button>
                  <Palette className="h-4 w-4" aria-hidden="true" />
                  Design a Physical Tag
                </Button>
              </Link>
            ) : undefined
          }
        />
      )}

      {/* Active / Ready Tags */}
      {activeTags.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#524E45]">
            Your Pet&apos;s Tags ({activeTags.length})
          </h2>
          <div className="space-y-5">{activeTags.map(renderTagCard)}</div>
        </section>
      )}

      {/* Past / Replaced / Revoked Tags — visually separated */}
      {pastTags.length > 0 && (
        <section className="space-y-4 border-t-2 border-[#171717]/15 pt-6">
          <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#524E45]">
            Past &amp; Inactive Identities ({pastTags.length})
          </h2>
          <div className="space-y-4">{pastTags.map(renderTagCard)}</div>
        </section>
      )}

      {/* Full QR Reveal Modal */}
      {viewingTag && (
        <ViewQrModal
          tag={viewingTag}
          petName={pet.name}
          copied={copiedId === viewingTag.id}
          onClose={() => setViewingTag(null)}
          onCopy={() => void handleCopy(viewingTag)}
          onDownload={(kind) => void handleDownload(viewingTag, kind)}
        />
      )}
    </div>
  )
}
