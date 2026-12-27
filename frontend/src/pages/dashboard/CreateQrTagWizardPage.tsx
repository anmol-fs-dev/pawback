import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Palette,
  QrCode,
  RotateCw,
  ShoppingCart,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { useAuth } from '@/features/auth/AuthContext'
import { petsApi } from '@/features/pets/petsApi'
import { qrApi } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import type { TagCustomization, TagShape } from '@/types/studio'

const STEPS = [
  { id: 1, label: 'Material' },
  { id: 2, label: 'Design' },
  { id: 3, label: 'Customise' },
  { id: 4, label: 'Preview' },
  { id: 5, label: 'Review' },
] as const

const SHAPE_LABELS: Record<TagShape, string> = {
  ROUND: 'Round',
  BONE: 'Bone',
  SHIELD: 'Shield',
  PAW: 'Paw',
  HEXAGON: 'Hexagon',
  MILITARY: 'Military',
}

const DECO_OPTIONS: Array<{ id: string; label: string; glyph: string }> = [
  { id: 'none', label: 'None', glyph: '' },
  { id: 'paw', label: 'Paw', glyph: '🐾' },
  { id: 'heart', label: 'Heart', glyph: '♥' },
  { id: 'bone', label: 'Bone', glyph: '🦴' },
  { id: 'star', label: 'Star', glyph: '★' },
]

const PLACEMENT_LABELS: Record<'center' | 'bottom' | 'back', string> = {
  center: 'Centre',
  bottom: 'Bottom',
  back: 'Back (Two-Sided)',
}

export function CreateQrTagWizardPage() {
  const { petId = '' } = useParams<{ petId: string }>()
  const [searchParams] = useSearchParams()
  const requestedTagId = searchParams.get('tagId') || ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()

  const [step, setStep] = useState<number>(1)
  const [selectedProductSlug, setSelectedProductSlug] = useState<string>('')
  const [selectedDesignId, setSelectedDesignId] = useState<string>('')

  const [shape, setShape] = useState<TagShape>('ROUND')
  const [colour, setColour] = useState<string>('')
  const [finish, setFinish] = useState<string>('')
  const [petNameDisplay, setPetNameDisplay] = useState<string>('')
  const [font, setFont] = useState<string>('Manrope')
  const [decoration, setDecoration] = useState<string>('none')
  const [qrPlacement, setQrPlacement] = useState<'center' | 'bottom' | 'back'>('center')
  const [previewSide, setPreviewSide] = useState<'front' | 'back'>('front')
  const [ownerPhonePrint, setOwnerPhonePrint] = useState<string>('')
  const [shortMessage, setShortMessage] = useState<string>('')
  const [tagLabel, setTagLabel] = useState<string>('Collar QR Tag')

  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<'save' | 'generate' | 'order' | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [completed, setCompleted] = useState<TagCustomization | null>(null)
  const [hydratedExisting, setHydratedExisting] = useState(false)
  const [hydratedName, setHydratedName] = useState(false)
  const [hydratedPhone, setHydratedPhone] = useState(false)

  const {
    data: pet,
    isLoading: petLoading,
    isError: petError,
    refetch: refetchPet,
  } = useQuery({
    queryKey: ['pet', petId],
    queryFn: () => petsApi.get(petId),
    enabled: Boolean(petId),
  })

  const { data: existingTags, isLoading: tagsLoading } = useQuery({
    queryKey: ['pet-qr-tags', petId],
    queryFn: () => qrApi.listForPet(petId),
    enabled: Boolean(petId),
  })

  const { data: categories, isLoading: catLoading } = useQuery({
    queryKey: ['tag-categories'],
    queryFn: () => studioApi.listCategories(),
  })

  const { data: categoryDesigns, isLoading: designsLoading } = useQuery({
    queryKey: ['tag-designs', selectedProductSlug],
    queryFn: () => studioApi.listDesigns({ product_slug: selectedProductSlug }),
    enabled: Boolean(selectedProductSlug),
  })

  const { data: allDesigns } = useQuery({
    queryKey: ['tag-designs-all'],
    queryFn: () => studioApi.listDesigns(),
  })

  // Resolve active QR tag strictly (never silently reuse a revoked/replaced tag!)
  const activeTag = useMemo(() => {
    if (!existingTags) return null
    if (requestedTagId) {
      return (
        existingTags.find((t) => t.id === requestedTagId && t.status === 'ACTIVE') ?? null
      )
    }
    return existingTags.find((t) => t.status === 'ACTIVE') ?? null
  }, [existingTags, requestedTagId])

  const requestedRevokedTag = useMemo(() => {
    if (!requestedTagId || !existingTags) return null
    const found = existingTags.find((t) => t.id === requestedTagId)
    return found && found.status !== 'ACTIVE' ? found : null
  }, [existingTags, requestedTagId])

  const selectedDesign = useMemo(
    () =>
      categoryDesigns?.find((d) => d.id === selectedDesignId) ??
      allDesigns?.find((d) => d.id === selectedDesignId) ??
      null,
    [categoryDesigns, allDesigns, selectedDesignId],
  )

  const availableVariants = useMemo(
    () => (selectedDesign?.variants ?? []).filter((v) => v.is_available),
    [selectedDesign],
  )

  // Hydrate pet name & owner phone defaults once (allow user to clear inputs freely)
  useEffect(() => {
    if (pet && !hydratedName) {
      setPetNameDisplay(pet.name.slice(0, 16))
      setHydratedName(true)
    }
  }, [pet, hydratedName])

  useEffect(() => {
    if (user?.phone && !hydratedPhone) {
      setOwnerPhonePrint(user.phone)
      setHydratedPhone(true)
    }
  }, [user, hydratedPhone])

  // If editing an existing active tag that already has a design, pre-select it once
  useEffect(() => {
    if (hydratedExisting || !activeTag?.latest_design || !allDesigns) return
    const ld = activeTag.latest_design
    const matchDesign = allDesigns.find((d) => d.id === ld.design_id)
    if (!matchDesign) return
    setHydratedExisting(true)
    setSelectedProductSlug(matchDesign.product_slug)
    setSelectedDesignId(matchDesign.id)
    setShape(ld.shape)
    setColour(ld.colour)
    setFinish(ld.finish)
    setPetNameDisplay(ld.pet_name_display || pet?.name || '')
    setFont(ld.font)
    setDecoration(ld.decoration)
    setQrPlacement(ld.qr_placement || 'center')
    setPreviewSide(ld.qr_placement === 'back' ? 'back' : 'front')
    if (requestedTagId) {
      setStep(3)
    }
  }, [hydratedExisting, activeTag, allDesigns, pet, requestedTagId])

  // Load pet's REAL permanent QR image preview (never regenerates token on cosmetic changes!)
  useEffect(() => {
    if (!activeTag) {
      setQrImageUrl(null)
      return
    }
    let active = true
    let objectUrl: string | null = null
    qrApi
      .fetchBlob(activeTag.id, 'png')
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setQrImageUrl(objectUrl)
      })
      .catch(() => {
        if (active) setQrImageUrl(null)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [activeTag])

  // Cascading supported variant options
  const availableShapes = useMemo(
    () => Array.from(new Set(availableVariants.map((v) => v.shape))),
    [availableVariants],
  )
  const availableColoursForShape = useMemo(() => {
    const map = new Map<string, string>()
    for (const v of availableVariants) {
      if (v.shape === shape && !map.has(v.colour)) {
        map.set(v.colour, v.colour_hex)
      }
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }))
  }, [availableVariants, shape])

  const availableFinishesForCombo = useMemo(
    () =>
      Array.from(
        new Set(
          availableVariants
            .filter((v) => v.shape === shape && v.colour === colour)
            .map((v) => v.finish),
        ),
      ),
    [availableVariants, shape, colour],
  )

  const selectedVariant = useMemo(
    () =>
      availableVariants.find(
        (v) => v.shape === shape && v.colour === colour && v.finish === finish,
      ) ?? availableVariants[0],
    [availableVariants, shape, colour, finish],
  )

  const handleSelectMaterial = (slug: string) => {
    setSelectedProductSlug(slug)
    setSelectedDesignId('')
    setErrorMsg(null)
    setStep(2)
  }

  const handleSelectDesign = (designId: string) => {
    const d = categoryDesigns?.find((x) => x.id === designId)
    if (!d) return
    setSelectedDesignId(d.id)
    const first = d.variants.find((v) => v.is_available)
    if (first) {
      setShape(first.shape)
      setColour(first.colour)
      setFinish(first.finish)
    }
    const cfg = d.template_configuration
    const maxLen = cfg.max_name_length ?? 16
    setPetNameDisplay((prev) => (prev || pet?.name || '').slice(0, maxLen))
    setFont(cfg.fonts?.[0] ?? 'Manrope')
    setDecoration(cfg.decorations?.[0] ?? 'none')
    const placements = cfg.qr_placements ?? ['center', 'bottom']
    setQrPlacement(placements[0] ?? 'center')
    setPreviewSide('front')
    setErrorMsg(null)
    setStep(3)
  }

  const handleSelectShape = (nextShape: TagShape) => {
    setShape(nextShape)
    const match = availableVariants.find((v) => v.shape === nextShape)
    if (match) {
      setColour(match.colour)
      setFinish(match.finish)
    }
  }

  const handleSelectColour = (nextColour: string) => {
    setColour(nextColour)
    const match = availableVariants.find((v) => v.shape === shape && v.colour === nextColour)
    if (match) {
      setFinish(match.finish)
    }
  }

  const persistDesign = async (): Promise<TagCustomization | null> => {
    if (!pet || !selectedDesign) {
      setErrorMsg('Please select a material and design template first.')
      return null
    }
    if (!petNameDisplay.trim()) {
      setErrorMsg('Please enter the pet name to display on the tag.')
      return null
    }
    return studioApi.createCustomization({
      pet_id: pet.id,
      design_id: selectedDesign.id,
      qr_tag_id: activeTag?.id ?? undefined,
      tag_label: activeTag ? undefined : tagLabel.trim() || 'Collar QR Tag',
      shape: selectedVariant?.shape ?? shape,
      colour: selectedVariant?.colour ?? colour,
      finish: selectedVariant?.finish ?? finish,
      pet_name_display: petNameDisplay.trim(),
      font,
      decoration,
      qr_placement: qrPlacement,
      owner_phone_print: selectedDesign.template_configuration.supports_phone
        ? ownerPhonePrint.trim() || null
        : null,
      short_message: selectedDesign.template_configuration.supports_message
        ? shortMessage.trim() || null
        : null,
    })
  }

  const handleSaveOrGenerate = async (mode: 'save' | 'generate') => {
    setErrorMsg(null)
    setSavedNotice(null)
    setBusyAction(mode)
    try {
      const saved = await persistDesign()
      if (!saved) return
      queryClient.invalidateQueries({ queryKey: ['pet-qr-tags', petId] })
      queryClient.invalidateQueries({ queryKey: ['pets'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      if (mode === 'save') {
        setSavedNotice(
          activeTag
            ? `Design saved and linked to ${pet?.name}'s existing permanent QR tag (${activeTag.masked_token}).`
            : `Design saved and ${pet?.name}'s permanent QR tag (${saved.qr_public_token.slice(-4)}) has been created.`,
        )
      } else {
        setCompleted(saved)
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save QR tag design.')
    } finally {
      setBusyAction(null)
    }
  }

  const handleOrderPhysical = async () => {
    if (!completed) return
    setBusyAction('order')
    setErrorMsg(null)
    try {
      await studioApi.addToCart(completed.id, 1)
      queryClient.invalidateQueries({ queryKey: ['cart'] })
      navigate('/cart')
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to add tag to cart.')
    } finally {
      setBusyAction(null)
    }
  }

  if (petLoading || tagsLoading || catLoading) {
    return <LoadingState label="Opening QR Tag Design Wizard…" />
  }
  if (petError || !pet) {
    return <ErrorState message="Could not load pet profile." onRetry={() => refetchPet()} />
  }
  if (pet.status === 'ARCHIVED') {
    return (
      <Card className="p-8 text-center space-y-3">
        <h1 className="text-xl font-extrabold text-[#171717]">Pet Profile Archived</h1>
        <p className="text-sm text-[#524E45]">
          New QR tags cannot be generated for an archived pet profile.
        </p>
        <Link to="/dashboard/pets" className="inline-block">
          <Button variant="outline">Back to My Pets</Button>
        </Link>
      </Card>
    )
  }

  const cfg = selectedDesign?.template_configuration ?? {}
  const maxNameLen = cfg.max_name_length ?? 16
  const allowedFonts = cfg.fonts ?? ['Manrope', 'Inter']
  const allowedDecos = cfg.decorations ?? ['none', 'paw', 'heart', 'star']
  const allowedPlacements = (cfg.qr_placements ?? ['center', 'bottom']) as Array<
    'center' | 'bottom' | 'back'
  >
  const basePrice = selectedDesign?.base_price_paise ?? 0
  const extraPrice = selectedVariant?.additional_price_paise ?? 0
  const totalPrice = basePrice + extraPrice

  // Confirmation View after Step 5 Generate QR Tag
  if (completed) {
    const cd = completed.customization_data
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Card className="p-6 sm:p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#D9EAE3] text-[#164E41]">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">
              {pet.name}&apos;s QR Tag Design is Ready!
            </h1>
            <p className="mt-1.5 text-sm text-[#524E45]">
              Permanent QR token{' '}
              <code className="font-mono font-semibold text-[#164E41]">
                ••••{completed.qr_public_token.slice(-4)}
              </code>{' '}
              is linked to <strong>{completed.design_name}</strong> ({completed.product_material}).
            </p>
          </div>

          <div className="mx-auto max-w-xs rounded-2xl border border-[#171717/20] bg-[#F3EBD8] p-5">
            <TagPreviewCanvas
              shape={cd.shape}
              colourHex={cd.colour_hex}
              finish={cd.finish}
              petName={cd.pet_name_display}
              font={cd.font}
              decoration={cd.decoration}
              qrPlacement={cd.qr_placement ?? 'center'}
              previewSide={cd.qr_placement === 'back' ? 'back' : 'front'}
              ownerPhone={cd.owner_phone_print ?? undefined}
              shortMessage={cd.short_message ?? undefined}
              qrImageUrl={qrImageUrl}
              qrTokenMasked={`••••${completed.qr_public_token.slice(-4)}`}
            />
          </div>

          {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

          {/* Order physical tag CTA */}
          <div className="mx-auto max-w-md pt-2 text-left">
            <Card className="border-[#0868C5]/40 bg-white p-5 space-y-3">
              <div>
                <Badge variant="default">{formatINR(completed.unit_price_paise)}</Badge>
                <h2 className="mt-2 font-display text-lg font-extrabold text-[#171717]">
                  Order Physical Tag
                </h2>
                <p className="text-xs text-[#524E45]">
                  We&apos;ll carry over your exact pet, design, colours, finish, and QR token into
                  your cart.
                </p>
              </div>
              <Button
                className="w-full"
                isLoading={busyAction === 'order'}
                disabled={Boolean(busyAction)}
                onClick={() => void handleOrderPhysical()}
              >
                <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                Order Physical Tag
              </Button>
            </Card>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link to={`/dashboard/pets/${pet.id}/qr`}>
              <Button variant="outline" size="sm">
                Back to Manage QR Tags
              </Button>
            </Link>
            <a href={completed.qr_public_url} target="_blank" rel="noopener noreferrer">
              <Button variant="ghost" size="sm">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Test Public Pet Page
              </Button>
            </a>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header & Stepper */}
      <div>
        <Link
          to={`/dashboard/pets/${pet.id}/qr`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E45] hover:text-[#164E41]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Manage QR Tags
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">
              Create &amp; Design QR Tag — {pet.name}
            </h1>
            <p className="mt-1 text-sm text-[#524E45]">
              {activeTag
                ? `Customising ${pet.name}’s existing permanent QR tag (${activeTag.masked_token}) — your public URL stays unchanged.`
                : `Choose a material, pick a style, personalise the details, and link ${pet.name}’s permanent QR identity.`}
            </p>
          </div>
        </div>
      </div>

      {requestedRevokedTag && (
        <Alert variant="warning">
          Tag <strong>{requestedRevokedTag.masked_token}</strong> is {requestedRevokedTag.status}{' '}
          and cannot be reactivated by customisation. Saving will use{' '}
          {activeTag ? `active tag ${activeTag.masked_token}` : 'a brand new active QR tag'}.
        </Alert>
      )}

      {/* Horizontal Stepper */}
      <nav aria-label="QR Design Wizard Steps" className="overflow-x-auto pb-1">
        <ol className="flex items-center gap-2 min-w-max">
          {STEPS.map((s) => {
            const isCurrent = step === s.id
            const isDone = step > s.id
            const canClick =
              s.id === 1 ||
              (s.id === 2 && Boolean(selectedProductSlug)) ||
              (s.id >= 3 && Boolean(selectedDesign))
            return (
              <li key={s.id} className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canClick}
                  onClick={() => canClick && setStep(s.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isCurrent
                      ? 'bg-[#164E41] text-white'
                      : isDone
                        ? 'bg-[#FFD000/35] text-[#164E41] cursor-pointer'
                        : canClick
                          ? 'bg-white border border-[#171717/40] text-[#171717] cursor-pointer'
                          : 'bg-white/60 border border-[#171717/20] text-[#524E45]/60 cursor-not-allowed'
                  }`}
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[10px]">
                    {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : s.id}
                  </span>
                  {s.label}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      {savedNotice && <Alert variant="success">{savedNotice}</Alert>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {/* STEP 1: SELECT MATERIAL */}
      {step === 1 && (
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#171717]">Step 1: Select Physical Tag Material</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {categories?.map((cat) => {
              const isSelected = selectedProductSlug === cat.slug
              return (
                <Card
                  key={cat.product_id}
                  className={`group flex flex-col overflow-hidden transition-all ${
                    isSelected
                      ? 'border-[#164E41] ring-2 ring-[#164E41]/15 shadow-md'
                      : 'hover:border-[#0868C5] hover:shadow-md'
                  }`}
                >
                  <div className="relative aspect-[4/3] bg-[#FFD000/35] overflow-hidden">
                    {cat.image_url && (
                      <img
                        src={cat.image_url}
                        alt={cat.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    )}
                    <Badge className="absolute right-3 top-3 bg-white/95 text-[#164E41]">
                      {cat.design_count} designs
                    </Badge>
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-display text-base font-extrabold text-[#171717]">
                      {cat.name}
                    </h3>
                    <p className="mt-0.5 text-xs font-semibold text-[#0868C5]">
                      From {formatINR(cat.starting_price_paise)}
                    </p>
                    <p className="mt-2 flex-1 text-xs leading-relaxed text-[#524E45]">
                      {cat.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {cat.available_finishes.slice(0, 3).map((fin) => (
                        <span
                          key={fin}
                          className="rounded-md border border-[#171717/20] bg-[#F3EBD8] px-2 py-0.5 text-[10px] text-[#524E45]"
                        >
                          {fin}
                        </span>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      className="mt-4 w-full"
                      variant={isSelected ? 'primary' : 'outline'}
                      onClick={() => handleSelectMaterial(cat.slug)}
                    >
                      Select Material
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </Card>
              )
            })}
          </div>
        </section>
      )}

      {/* STEP 2: SELECT DESIGN */}
      {step === 2 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#171717]">
              Step 2: Choose a Design —{' '}
              <span className="text-[#164E41]">
                {categories?.find((c) => c.slug === selectedProductSlug)?.name}
              </span>
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Change Material
            </Button>
          </div>

          {designsLoading ? (
            <LoadingState label="Loading design templates…" />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3">
              {categoryDesigns?.map((design) => {
                const firstVar = design.variants.find((v) => v.is_available)
                const isSelected = selectedDesignId === design.id
                const uniqueFinishes = Array.from(
                  new Set(design.variants.filter((v) => v.is_available).map((v) => v.finish)),
                )
                return (
                  <Card
                    key={design.id}
                    className={`flex flex-col overflow-hidden transition-all ${
                      isSelected
                        ? 'border-[#164E41] ring-2 ring-[#164E41]/15'
                        : 'hover:border-[#0868C5] hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-center justify-center bg-[#F3EBD8] p-4 sm:p-5">
                      <TagPreviewCanvas
                        compact
                        shape={design.base_shape}
                        colourHex={firstVar?.colour_hex ?? '#164E41'}
                        finish={firstVar?.finish ?? 'Matte'}
                        petName={pet.name}
                        font={design.template_configuration.fonts?.[0] ?? 'Manrope'}
                        decoration={
                          design.template_configuration.decorations?.includes('paw') ? 'paw' : 'none'
                        }
                        qrImageUrl={qrImageUrl}
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-4 sm:p-5">
                      <h3 className="font-display text-base font-extrabold text-[#171717]">
                        {design.name}
                      </h3>
                      <p className="text-[11px] font-medium text-[#0868C5]">
                        {design.product_material}
                      </p>
                      <p className="mt-1.5 flex-1 text-xs text-[#524E45] hidden sm:block">
                        {design.description}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {uniqueFinishes.map((fin) => (
                          <span
                            key={fin}
                            className="rounded-md border border-[#171717/20] bg-[#F3EBD8] px-2 py-0.5 text-[10px] text-[#524E45]"
                          >
                            {fin}
                          </span>
                        ))}
                      </div>
                      <div className="mt-3.5 flex flex-col gap-2 border-t border-[#171717/20] pt-3">
                        <span className="font-display text-lg font-extrabold text-[#164E41]">
                          {formatINR(design.starting_price_paise)}
                        </span>
                        <Button
                          size="sm"
                          className="w-full"
                          onClick={() => handleSelectDesign(design.id)}
                        >
                          Select Design
                        </Button>
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* STEP 3: CUSTOMISE TAG (3-col desktop, preview-first mobile) */}
      {step === 3 && selectedDesign && (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* CENTRE PREVIEW */}
          <div className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-20">
            <Card className="p-6 text-center space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#164E41]">
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Preview
                </span>
                {qrPlacement === 'back' && (
                  <div className="inline-flex rounded-lg border border-[#171717/40] bg-[#F3EBD8] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewSide('front')}
                      className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                        previewSide === 'front' ? 'bg-white text-[#164E41] shadow-xs' : 'text-[#524E45]'
                      }`}
                    >
                      Front
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSide('back')}
                      className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                        previewSide === 'back' ? 'bg-white text-[#164E41] shadow-xs' : 'text-[#524E45]'
                      }`}
                    >
                      Back (QR)
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#171717/20] bg-[#F3EBD8] p-5">
                <TagPreviewCanvas
                  shape={selectedVariant?.shape ?? shape}
                  colourHex={selectedVariant?.colour_hex ?? '#164E41'}
                  finish={selectedVariant?.finish ?? finish}
                  petName={petNameDisplay || pet.name}
                  font={font}
                  decoration={decoration}
                  qrPlacement={qrPlacement}
                  previewSide={qrPlacement === 'back' ? previewSide : 'front'}
                  ownerPhone={cfg.supports_phone ? ownerPhonePrint : undefined}
                  shortMessage={cfg.supports_message ? shortMessage : undefined}
                  qrImageUrl={qrImageUrl}
                  qrTokenMasked={activeTag?.masked_token}
                  dimensionsLabel={cfg.dimensions_mm || selectedDesign.dimensions || undefined}
                />
              </div>

              <p className="text-xs text-[#524E45]">
                {activeTag
                  ? `Showing ${pet.name}’s real permanent QR code. Changes never generate a new token.`
                  : `A permanent Level-H QR token will be created and linked to ${pet.name} when you generate.`}
              </p>
            </Card>
          </div>

          {/* LEFT CONTROLS */}
          <div className="order-2 lg:order-1 lg:col-span-4 space-y-4">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#164E41]">
                  Appearance
                </h2>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="text-xs font-semibold text-[#0868C5] hover:underline cursor-pointer"
                >
                  Change design
                </button>
              </div>

              <div className="space-y-2">
                <Label>Shape</Label>
                <div className="flex flex-wrap gap-2">
                  {availableShapes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleSelectShape(s)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        shape === s
                          ? 'border-[#164E41] bg-[#164E41] text-white'
                          : 'border-[#171717/40] bg-white text-[#171717]'
                      }`}
                    >
                      {SHAPE_LABELS[s] ?? s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Colour — {colour}</Label>
                <div className="flex flex-wrap gap-2">
                  {availableColoursForShape.map((c) => {
                    const active = colour === c.name
                    return (
                      <button
                        key={c.name}
                        type="button"
                        title={c.name}
                        aria-label={`Colour ${c.name}`}
                        onClick={() => handleSelectColour(c.name)}
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 cursor-pointer ${
                          active ? 'border-[#164E41] scale-110' : 'border-[#171717/40]'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {active && (
                          <Check
                            className={`h-3.5 w-3.5 ${
                              c.hex.toLowerCase() === '#ffffff' || c.hex.toLowerCase() === '#eaf2ee'
                                ? 'text-[#164E41]'
                                : 'text-white'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Finish</Label>
                <div className="flex flex-wrap gap-2">
                  {availableFinishesForCombo.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFinish(f)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        finish === f
                          ? 'border-[#164E41] bg-[#FFD000/35] text-[#164E41]'
                          : 'border-[#171717/40] bg-white text-[#171717]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>QR Placement</Label>
                <div className="flex flex-wrap gap-2">
                  {allowedPlacements.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setQrPlacement(p)
                        setPreviewSide(p === 'back' ? 'back' : 'front')
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        qrPlacement === p
                          ? 'border-[#164E41] bg-[#FFD000/35] text-[#164E41]'
                          : 'border-[#171717/40] bg-white text-[#171717]'
                      }`}
                    >
                      {PLACEMENT_LABELS[p]}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#164E41]">
                Text &amp; Details
              </h2>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <Label htmlFor="wiz-name">Pet name on tag</Label>
                  <span className="text-[11px] text-[#524E45]">
                    {petNameDisplay.length}/{maxNameLen}
                  </span>
                </div>
                <Input
                  id="wiz-name"
                  maxLength={maxNameLen}
                  value={petNameDisplay}
                  onChange={(e) => setPetNameDisplay(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Typography</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {allowedFonts.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFont(f)}
                      className={`rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer ${
                        font === f
                          ? 'border-[#164E41] bg-[#FFD000/35] text-[#164E41]'
                          : 'border-[#171717/40] bg-white text-[#171717]'
                      }`}
                      style={{
                        fontFamily:
                          f === 'Playfair Display' ? 'Georgia, serif' : `${f}, sans-serif`,
                      }}
                    >
                      {f.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Decorative element</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DECO_OPTIONS.filter((d) => allowedDecos.includes(d.id)).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDecoration(d.id)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        decoration === d.id
                          ? 'border-[#164E41] bg-[#FFD000/35] text-[#164E41]'
                          : 'border-[#171717/40] bg-white text-[#171717]'
                      }`}
                    >
                      {d.glyph ? `${d.glyph} ` : ''}
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {!activeTag && (
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-label">QR Tag label (internal)</Label>
                  <Input
                    id="wiz-label"
                    placeholder="e.g. Daily Collar"
                    value={tagLabel}
                    onChange={(e) => setTagLabel(e.target.value)}
                  />
                </div>
              )}

              {cfg.supports_phone && (
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-phone">Owner phone on tag (optional)</Label>
                  <Input
                    id="wiz-phone"
                    type="tel"
                    value={ownerPhonePrint}
                    onChange={(e) => setOwnerPhonePrint(e.target.value)}
                  />
                </div>
              )}

              {cfg.supports_message && (
                <div className="space-y-1.5">
                  <Label htmlFor="wiz-msg">Short message (optional)</Label>
                  <Input
                    id="wiz-msg"
                    maxLength={cfg.max_message_length ?? 24}
                    placeholder="e.g. Call if found"
                    value={shortMessage}
                    onChange={(e) => setShortMessage(e.target.value)}
                  />
                </div>
              )}
            </Card>
          </div>

          {/* RIGHT SUMMARY */}
          <div className="order-3 lg:col-span-3 lg:sticky lg:top-20">
            <Card className="p-5 space-y-4">
              <h2 className="text-base font-bold text-[#171717]">Tag Summary</h2>
              <dl className="space-y-1.5 text-xs">
                <Row label="Pet" value={pet.name} />
                <Row label="Material" value={selectedDesign.product_material} />
                <Row label="Design" value={selectedDesign.name} />
                <Row label="Shape" value={SHAPE_LABELS[selectedVariant?.shape ?? shape]} />
                <Row label="Colour" value={selectedVariant?.colour ?? colour} />
                <Row label="Finish" value={selectedVariant?.finish ?? finish} />
                <Row label="QR Position" value={PLACEMENT_LABELS[qrPlacement]} />
                <div className="border-t border-[#171717/20] pt-2 mt-2 space-y-1">
                  <Row label="Base price" value={formatINR(basePrice)} />
                  <Row
                    label="Design charge"
                    value={extraPrice > 0 ? `+${formatINR(extraPrice)}` : 'Included'}
                  />
                </div>
              </dl>
              <div className="flex items-baseline justify-between border-t border-[#171717/20] pt-3">
                <span className="text-sm font-bold">Total</span>
                <span className="font-display text-2xl font-extrabold text-[#164E41]">
                  {formatINR(totalPrice)}
                </span>
              </div>
              <Button className="w-full" onClick={() => setStep(4)}>
                Continue to Full Preview
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="outline" size="sm" className="w-full" onClick={() => setStep(2)}>
                Back to Designs
              </Button>
            </Card>
          </div>
        </div>
      )}

      {/* STEP 4: DEDICATED LIVE PREVIEW */}
      {step === 4 && selectedDesign && (
        <Card className="mx-auto max-w-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-left">
              <h2 className="text-xl font-extrabold text-[#171717]">Step 4: Full Tag Preview</h2>
              <p className="text-xs text-[#524E45]">
                Inspect spacing, text clarity, and QR placement before final review.
              </p>
            </div>
            {qrPlacement === 'back' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewSide((s) => (s === 'front' ? 'back' : 'front'))}
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                Flip to {previewSide === 'front' ? 'Back (QR)' : 'Front (Name)'}
              </Button>
            )}
          </div>

          <div className="rounded-2xl border border-[#171717/20] bg-[#F3EBD8] px-4 py-8">
            <TagPreviewCanvas
              shape={selectedVariant?.shape ?? shape}
              colourHex={selectedVariant?.colour_hex ?? '#164E41'}
              finish={selectedVariant?.finish ?? finish}
              petName={petNameDisplay || pet.name}
              font={font}
              decoration={decoration}
              qrPlacement={qrPlacement}
              previewSide={qrPlacement === 'back' ? previewSide : 'front'}
              ownerPhone={cfg.supports_phone ? ownerPhonePrint : undefined}
              shortMessage={cfg.supports_message ? shortMessage : undefined}
              qrImageUrl={qrImageUrl}
              qrTokenMasked={activeTag?.masked_token}
              dimensionsLabel={cfg.dimensions_mm || selectedDesign.dimensions || undefined}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button variant="outline" onClick={() => setStep(3)}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Edit
            </Button>
            <Button size="lg" onClick={() => setStep(5)}>
              Proceed to Final Review
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 5: FINAL REVIEW */}
      {step === 5 && selectedDesign && (
        <Card className="mx-auto max-w-4xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-2xl font-extrabold text-[#171717]">Step 5: Final Review</h2>
            <p className="mt-1 text-sm text-[#524E45]">
              Confirm every detail before saving or generating {pet.name}&apos;s QR tag. Downloading
              your digital QR artwork is always free.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 md:items-center">
            <div className="rounded-2xl border border-[#171717/20] bg-[#F3EBD8] p-6 text-center">
              <TagPreviewCanvas
                shape={selectedVariant?.shape ?? shape}
                colourHex={selectedVariant?.colour_hex ?? '#164E41'}
                finish={selectedVariant?.finish ?? finish}
                petName={petNameDisplay || pet.name}
                font={font}
                decoration={decoration}
                qrPlacement={qrPlacement}
                previewSide={qrPlacement === 'back' ? 'back' : 'front'}
                ownerPhone={cfg.supports_phone ? ownerPhonePrint : undefined}
                shortMessage={cfg.supports_message ? shortMessage : undefined}
                qrImageUrl={qrImageUrl}
                qrTokenMasked={activeTag?.masked_token}
                dimensionsLabel={cfg.dimensions_mm || selectedDesign.dimensions || undefined}
              />
            </div>

            <div className="space-y-4">
              <dl className="space-y-2 rounded-xl border border-[#171717/20] bg-white p-4 text-sm">
                <Row label="Selected Pet" value={pet.name} />
                <Row label="Material" value={selectedDesign.product_material} />
                <Row label="Design" value={selectedDesign.name} />
                <Row label="Shape" value={SHAPE_LABELS[selectedVariant?.shape ?? shape]} />
                <Row label="Colour" value={selectedVariant?.colour ?? colour} />
                <Row label="Finish" value={selectedVariant?.finish ?? finish} />
                <Row label="Pet Name on Tag" value={petNameDisplay} />
                <Row label="Typography" value={font} />
                <Row label="QR Placement" value={PLACEMENT_LABELS[qrPlacement]} />
                <Row
                  label="QR Token"
                  value={activeTag ? `${activeTag.masked_token} (Reused)` : 'New token on generate'}
                />
                <div className="border-t border-[#171717/20] pt-2 mt-2 space-y-1.5">
                  <Row label="Base price" value={formatINR(basePrice)} />
                  <Row
                    label="Customisation charge"
                    value={extraPrice > 0 ? `+${formatINR(extraPrice)}` : '₹0'}
                  />
                  <div className="flex justify-between pt-1 text-base font-extrabold text-[#164E41]">
                    <dt>Total physical tag price</dt>
                    <dd>{formatINR(totalPrice)}</dd>
                  </div>
                </div>
              </dl>

              <div className="flex flex-col gap-2.5">
                <Button
                  size="lg"
                  className="w-full"
                  isLoading={busyAction === 'generate'}
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleSaveOrGenerate('generate')}
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  Generate QR Tag
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  isLoading={busyAction === 'save'}
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleSaveOrGenerate('save')}
                >
                  Save Design
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  disabled={Boolean(busyAction)}
                  onClick={() => setStep(3)}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to Edit
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-[#524E45]">{label}</dt>
      <dd className="text-right font-semibold text-[#171717]">{value}</dd>
    </div>
  )
}
