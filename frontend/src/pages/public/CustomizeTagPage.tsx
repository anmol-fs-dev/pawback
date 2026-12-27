import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  Minus,
  Plus,
  QrCode,
  ShoppingCart,
  Sparkles,
} from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { useAuth } from '@/features/auth/AuthContext'
import { petsApi } from '@/features/pets/petsApi'
import { qrApi } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'
import { usePageMeta } from '@/lib/usePageMeta'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import type { SetupMode, TagShape } from '@/types/studio'

interface CustomizerDraft {
  setupMode?: SetupMode
  shape: TagShape
  colour: string
  finish: string
  petNameDisplay: string
  font: string
  decoration: string
  ownerPhonePrint: string
  shortMessage: string
  quantity: number
  intent?: 'cart' | 'buy' | null
}

function getDraftStorageKey(designId: string) {
  return `pawback:customizer-draft:${designId}`
}

function readCustomizerDraft(designId: string): CustomizerDraft | null {
  if (!designId) return null
  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(designId))
    if (!raw) return null
    return JSON.parse(raw) as CustomizerDraft
  } catch {
    return null
  }
}

function saveCustomizerDraft(designId: string, draft: CustomizerDraft) {
  if (!designId) return
  try {
    window.localStorage.setItem(getDraftStorageKey(designId), JSON.stringify(draft))
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

function clearCustomizerDraft(designId: string) {
  if (!designId) return
  try {
    window.localStorage.removeItem(getDraftStorageKey(designId))
  } catch {
    // Ignore
  }
}

const SHAPE_LABELS: Record<TagShape, string> = {
  ROUND: 'Round',
  BONE: 'Bone',
  SHIELD: 'Shield',
  PAW: 'Paw',
  HEXAGON: 'Hexagon',
  MILITARY: 'Military',
}

const DECO_OPTIONS: Array<{ id: string; label: string; glyph: string }> = [
  { id: 'none', label: 'None', glyph: '—' },
  { id: 'paw', label: 'Paw', glyph: '🐾' },
  { id: 'heart', label: 'Heart', glyph: '♥' },
  { id: 'bone', label: 'Bone', glyph: '🦴' },
  { id: 'star', label: 'Star', glyph: '★' },
]

export function CustomizeTagPage() {
  usePageMeta(
    'Customise Your QR Pet ID Tag | PAWBACK',
    'Personalise your Pawback QR pet collar tag for your pet now, set it up later, or send it unclaimed as a gift.',
  )
  const { designId = '' } = useParams<{ designId: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { isAuthenticated, user } = useAuth()

  const {
    data: design,
    isLoading: designLoading,
    isError: designError,
    refetch: refetchDesign,
  } = useQuery({
    queryKey: ['tag-design', designId],
    queryFn: () => studioApi.getDesign(designId),
    enabled: Boolean(designId),
  })

  const { data: pets, isLoading: petsLoading } = useQuery({
    queryKey: ['pets', 'customizer'],
    queryFn: () => petsApi.list({ include_archived: false }),
    enabled: isAuthenticated,
  })

  const [setupMode, setSetupMode] = useState<SetupMode>('NOW')
  const [selectedPetId, setSelectedPetId] = useState('')
  const [shape, setShape] = useState<TagShape>('ROUND')
  const [colour, setColour] = useState('')
  const [finish, setFinish] = useState('')
  const [petNameDisplay, setPetNameDisplay] = useState('')
  const [font, setFont] = useState('Manrope')
  const [decoration, setDecoration] = useState('none')
  const [ownerPhonePrint, setOwnerPhonePrint] = useState('')
  const [shortMessage, setShortMessage] = useState('')
  const [quantity, setQuantity] = useState(1)

  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null)
  const [qrTokenMasked, setQrTokenMasked] = useState<string | null>(null)
  const [qrTagId, setQrTagId] = useState<string | null>(null)
  const [qrLoading, setQrLoading] = useState(false)

  const [actionBusy, setActionBusy] = useState<'cart' | 'buy' | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [restoredFromDraft, setRestoredFromDraft] = useState(false)
  const [draftChecked, setDraftChecked] = useState(false)

  const availableVariants = useMemo(
    () => (design?.variants ?? []).filter((v) => v.is_available),
    [design],
  )

  // Initialize supported defaults when design loads — or restore saved guest draft cleanly
  useEffect(() => {
    if (!design || availableVariants.length === 0 || draftChecked) return
    const savedDraft = readCustomizerDraft(design.id)
    const cfg = design.template_configuration
    if (savedDraft) {
      const validVariant =
        availableVariants.find(
          (v) =>
            v.shape === savedDraft.shape &&
            v.colour === savedDraft.colour &&
            v.finish === savedDraft.finish,
        ) ?? availableVariants[0]
      setShape(validVariant.shape)
      setColour(validVariant.colour)
      setFinish(validVariant.finish)
      if (savedDraft.setupMode) setSetupMode(savedDraft.setupMode)
      setPetNameDisplay(savedDraft.petNameDisplay.slice(0, cfg.max_name_length ?? 16))
      setFont(
        cfg.fonts?.includes(savedDraft.font)
          ? savedDraft.font
          : (cfg.fonts?.[0] ?? 'Manrope'),
      )
      setDecoration(
        cfg.decorations?.includes(savedDraft.decoration)
          ? savedDraft.decoration
          : (cfg.decorations?.[0] ?? 'none'),
      )
      setOwnerPhonePrint(savedDraft.ownerPhonePrint || '')
      setShortMessage(savedDraft.shortMessage || '')
      setQuantity(Math.min(20, Math.max(1, Number(savedDraft.quantity) || 1)))
      setRestoredFromDraft(true)
      setFeedback('Welcome back! We restored your custom tag design.')
    } else {
      const first = availableVariants[0]
      setShape(first.shape)
      setColour(first.colour)
      setFinish(first.finish)
      setFont(cfg.fonts?.[0] ?? 'Manrope')
      setDecoration(cfg.decorations?.[0] ?? 'none')
    }
    setDraftChecked(true)
  }, [design, availableVariants, draftChecked])

  // Auto-select first registered pet & default phone (without overwriting restored draft name/phone)
  useEffect(() => {
    if (pets && pets.length > 0 && !selectedPetId) {
      setSelectedPetId(pets[0].id)
    }
  }, [pets, selectedPetId])

  useEffect(() => {
    if (!draftChecked || restoredFromDraft) return
    const pet = pets?.find((p) => p.id === selectedPetId)
    if (pet && !petNameDisplay) {
      const maxLen = design?.template_configuration.max_name_length ?? 16
      setPetNameDisplay(pet.name.slice(0, maxLen))
    }
  }, [selectedPetId, pets, design, draftChecked, restoredFromDraft, petNameDisplay])

  useEffect(() => {
    if (!draftChecked || restoredFromDraft) return
    if (user?.phone && !ownerPhonePrint) {
      setOwnerPhonePrint(user.phone)
    }
  }, [user, ownerPhonePrint, draftChecked, restoredFromDraft])

  // Fetch selected pet's REAL permanent QR tag PNG (never changes on cosmetic edits!)
  useEffect(() => {
    if (!isAuthenticated || !selectedPetId) {
      setQrImageUrl(null)
      setQrTokenMasked(null)
      setQrTagId(null)
      return
    }
    let active = true
    let objectUrl: string | null = null
    setQrLoading(true)

    ;(async () => {
      try {
        const tags = await qrApi.listForPet(selectedPetId)
        const activeTag = tags.find((t) => t.status === 'ACTIVE')
        if (!activeTag) {
          if (active) {
            setQrImageUrl(null)
            setQrTokenMasked(null)
            setQrTagId(null)
          }
          return
        }
        const blob = await qrApi.fetchBlob(activeTag.id, 'png')
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setQrImageUrl(objectUrl)
        setQrTokenMasked(activeTag.masked_token)
        setQrTagId(activeTag.id)
      } catch {
        if (active) {
          setQrImageUrl(null)
          setQrTokenMasked(null)
        }
      } finally {
        if (active) setQrLoading(false)
      }
    })()

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [isAuthenticated, selectedPetId])

  // Compute strictly valid cascading option sets from manufacturer variants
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

  // Keep cascading values valid when shape or colour changes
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

  if (designLoading) return <LoadingState label="Opening Design Studio…" />
  if (designError || !design) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14">
        <ErrorState
          title="Design not found"
          message="This tag design may no longer be active."
          onRetry={() => refetchDesign()}
        />
      </div>
    )
  }

  const cfg = design.template_configuration
  const maxNameLen = cfg.max_name_length ?? 16
  const allowedFonts = cfg.fonts ?? ['Manrope', 'Inter']
  const allowedDecos = cfg.decorations ?? ['none', 'paw', 'heart', 'star']
  const basePrice = design.base_price_paise
  const variantExtra = selectedVariant?.additional_price_paise ?? 0
  const unitPrice = basePrice + variantExtra
  const totalPrice = unitPrice * quantity
  const selectedPet = pets?.find((p) => p.id === selectedPetId)

  const persistCustomization = async (intent: 'cart' | 'buy') => {
    if (!isAuthenticated) {
      saveCustomizerDraft(design.id, {
        setupMode,
        shape: selectedVariant?.shape ?? shape,
        colour: selectedVariant?.colour ?? colour,
        finish: selectedVariant?.finish ?? finish,
        petNameDisplay,
        font,
        decoration,
        ownerPhonePrint: setupMode === 'GIFT' ? '' : ownerPhonePrint,
        shortMessage,
        quantity,
        intent,
      })
      navigate('/login', { state: { from: { pathname: `/customize/${design.id}` } } })
      return null
    }
    if (setupMode === 'NOW' && !selectedPetId) {
      setErrorMsg('Please select a registered pet or choose Set Up Later / Gift.')
      return null
    }
    if (!petNameDisplay.trim()) {
      setErrorMsg(
        setupMode === 'GIFT'
          ? 'Please enter the name or label to print on the gift tag.'
          : 'Please enter the pet name to display on the tag.',
      )
      return null
    }
    return studioApi.createCustomization({
      pet_id: setupMode === 'NOW' ? selectedPetId : null,
      setup_mode: setupMode,
      design_id: design.id,
      qr_tag_id: setupMode === 'NOW' ? qrTagId ?? undefined : undefined,
      shape: selectedVariant?.shape ?? shape,
      colour: selectedVariant?.colour ?? colour,
      finish: selectedVariant?.finish ?? finish,
      pet_name_display: petNameDisplay.trim(),
      font,
      decoration,
      owner_phone_print:
        setupMode !== 'GIFT' && cfg.supports_phone ? ownerPhonePrint.trim() || null : null,
      short_message: cfg.supports_message ? shortMessage.trim() || null : null,
    })
  }

  const handleAddToCart = async (goToCart: boolean) => {
    setErrorMsg(null)
    setFeedback(null)
    const intent = goToCart ? 'buy' : 'cart'
    setActionBusy(intent)
    try {
      const saved = await persistCustomization(intent)
      if (!saved) return
      await studioApi.addToCart(saved.id, quantity)
      clearCustomizerDraft(design.id)
      setRestoredFromDraft(false)
      queryClient.invalidateQueries({ queryKey: ['cart'] })
      setQrTokenMasked(`••••${saved.qr_public_token.slice(-4)}`)
      setQrTagId(saved.qr_tag_id)
      if (goToCart) {
        navigate('/cart')
      } else {
        setFeedback('Custom tag saved and added to your cart with its real QR token!')
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save customization.')
    } finally {
      setActionBusy(null)
    }
  }

  return (
    <div className="bg-[#F3EBD8] min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E45] hover:text-[#164E41]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Tag Studio
            </Link>
            <h1 className="mt-1.5 text-2xl font-extrabold text-[#171717] sm:text-3xl">
              {design.name}{' '}
              <span className="text-base font-semibold text-[#0868C5]">
                • {design.product_name}
              </span>
            </h1>
          </div>
          <Link to="/cart">
            <Button variant="outline" size="sm">
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              View Cart
            </Button>
          </Link>
        </div>

        {feedback && <Alert variant="success">{feedback}</Alert>}
        {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

        {/* Responsive 3-column desktop layout / stacked mobile flow */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* CENTRE PREVIEW (shown FIRST on mobile so user inspects preview immediately!) */}
          <div className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-20">
            <Card className="bg-white p-6 sm:p-8 text-center">
              <div className="mb-3 flex items-center justify-between text-xs text-[#524E45]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#164E41]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Live Tag Preview
                </span>
                <Badge variant="default">{selectedVariant?.finish ?? finish}</Badge>
              </div>

              <div className="rounded-2xl bg-[#F3EBD8] px-4 py-6 border border-[#171717/20]">
                <TagPreviewCanvas
                  shape={selectedVariant?.shape ?? shape}
                  colourHex={selectedVariant?.colour_hex ?? '#164E41'}
                  finish={selectedVariant?.finish ?? finish}
                  petName={petNameDisplay || selectedPet?.name || 'YOUR PET'}
                  font={font}
                  decoration={decoration}
                  ownerPhone={cfg.supports_phone ? ownerPhonePrint : undefined}
                  shortMessage={cfg.supports_message ? shortMessage : undefined}
                  qrImageUrl={qrImageUrl}
                  qrTokenMasked={qrTokenMasked}
                  dimensionsLabel={cfg.dimensions_mm || design.dimensions || undefined}
                />
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#524E45]">
                {qrLoading
                  ? 'Loading your pet’s permanent QR code…'
                  : qrImageUrl
                    ? 'Showing your pet’s actual Level-H permanent QR code. Cosmetic changes never alter your QR token.'
                    : selectedPet
                      ? 'This pet does not have an active QR tag yet — saving will automatically reserve one using our secure QR generator.'
                      : 'Sign in and select a pet to preview their real scannable QR code.'}
              </p>
            </Card>
          </div>

          {/* LEFT PANEL: Customisation Controls */}
          <div className="order-2 lg:order-1 lg:col-span-4 space-y-4">
            {/* A. Setup Mode & Pet */}
            <Card className="p-5 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#164E41]">
                1. Who is this tag for?
              </h2>
              <div className="grid gap-2">
                {(
                  [
                    {
                      id: 'NOW' as SetupMode,
                      title: 'Set up my pet now',
                      desc: 'Link directly to a registered pet and preview their QR.',
                    },
                    {
                      id: 'LATER' as SetupMode,
                      title: "I'll activate it later",
                      desc: 'No pet profile needed yet. Claim with the code inside your package.',
                    },
                    {
                      id: 'GIFT' as SetupMode,
                      title: 'This is a gift',
                      desc: 'Ships unclaimed with no buyer contact info attached.',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSetupMode(opt.id)}
                    className={`rounded-xl border-2 p-3 text-left transition-colors cursor-pointer ${
                      setupMode === opt.id
                        ? 'border-[#164E41] bg-[#FFD000]/30'
                        : 'border-[#171717]/20 bg-white hover:border-[#164E41]'
                    }`}
                  >
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[#171717]">
                      {opt.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#524E45]">{opt.desc}</p>
                  </button>
                ))}
              </div>

              {setupMode === 'LATER' && (
                <Alert variant="info" className="text-xs">
                  We&apos;ll reserve a unique unclaimed tag with a concealed one-time claim code
                  inside the package so you can activate it whenever you&apos;re ready.
                </Alert>
              )}

              {setupMode === 'GIFT' && (
                <Alert variant="info" className="text-xs">
                  Perfect for gifting! This tag stays strictly unclaimed and never stores your phone
                  number or account details as the recipient&apos;s contact.
                </Alert>
              )}

              {setupMode === 'NOW' && (
                !isAuthenticated ? (
                  <div className="space-y-2.5 text-sm text-[#524E45]">
                    <p>Sign in to link this tag to one of your registered pets and preview their real QR code.</p>
                    <Link
                      to="/login"
                      state={{ from: { pathname: `/customize/${design.id}` } }}
                      className="block"
                    >
                      <Button size="sm" className="w-full">
                        Sign In to Select Pet
                      </Button>
                    </Link>
                  </div>
                ) : petsLoading ? (
                  <p className="text-xs text-[#524E45]">Loading your pets…</p>
                ) : pets && pets.length === 0 ? (
                  <div className="space-y-2.5 text-sm text-[#524E45]">
                    <p>No pet added yet. Create a pet profile or choose &ldquo;I&apos;ll activate it later&rdquo; above.</p>
                    <Link to="/dashboard/pets/new" className="block">
                      <Button size="sm" className="w-full">
                        Add Your Pet
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <select
                    aria-label="Select pet"
                    className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                    value={selectedPetId}
                    onChange={(e) => setSelectedPetId(e.target.value)}
                  >
                    {pets?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.species})
                      </option>
                    ))}
                  </select>
                )
              )}
            </Card>

            {/* B. Shape, Colour, Finish */}
            <Card className="p-5 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#164E41]">
                2. Shape, Colour &amp; Finish
              </h2>

              <div className="space-y-2">
                <Label>Tag shape</Label>
                <div className="flex flex-wrap gap-2">
                  {availableShapes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleSelectShape(s)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        shape === s
                          ? 'border-[#164E41] bg-[#164E41] text-white'
                          : 'border-[#171717/40] bg-white text-[#171717] hover:border-[#164E41]'
                      }`}
                    >
                      {SHAPE_LABELS[s] ?? s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Colour — {colour}</Label>
                <div className="flex flex-wrap gap-2.5">
                  {availableColoursForShape.map((c) => {
                    const active = colour === c.name
                    return (
                      <button
                        key={c.name}
                        type="button"
                        title={c.name}
                        aria-label={`Colour ${c.name}`}
                        onClick={() => handleSelectColour(c.name)}
                        className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform cursor-pointer ${
                          active ? 'border-[#164E41] scale-110' : 'border-[#171717/40] hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      >
                        {active && (
                          <Check
                            className={`h-4 w-4 ${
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
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        finish === f
                          ? 'border-[#164E41] bg-[#FFD000/35] text-[#164E41]'
                          : 'border-[#171717/40] bg-white text-[#171717] hover:border-[#164E41]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </Card>

            {/* C. Personalisation */}
            <Card className="p-5 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#164E41]">
                3. Personalisation
              </h2>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="studio-pet-name">Name on tag</Label>
                  <span className="text-[11px] text-[#524E45]">
                    {petNameDisplay.length}/{maxNameLen}
                  </span>
                </div>
                <Input
                  id="studio-pet-name"
                  maxLength={maxNameLen}
                  placeholder="Pet's display name"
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
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        font === f
                          ? 'border-[#164E41] bg-[#FFD000/35] text-[#164E41]'
                          : 'border-[#171717/40] bg-white text-[#171717]'
                      }`}
                      style={{
                        fontFamily: f === 'Playfair Display' ? 'Georgia, serif' : `${f}, sans-serif`,
                      }}
                    >
                      {f.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Decorative icon</Label>
                <div className="flex flex-wrap gap-2">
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
                      {d.glyph !== '—' ? `${d.glyph} ` : ''}
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              {cfg.supports_phone && setupMode !== 'GIFT' && (
                <div className="space-y-1.5">
                  <Label htmlFor="studio-phone">Owner phone on tag (optional)</Label>
                  <Input
                    id="studio-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={ownerPhonePrint}
                    onChange={(e) => setOwnerPhonePrint(e.target.value)}
                  />
                </div>
              )}

              {cfg.supports_message && (
                <div className="space-y-1.5">
                  <Label htmlFor="studio-msg">Short printed message (optional)</Label>
                  <Input
                    id="studio-msg"
                    maxLength={cfg.max_message_length ?? 24}
                    placeholder="e.g. Call if found!"
                    value={shortMessage}
                    onChange={(e) => setShortMessage(e.target.value)}
                  />
                </div>
              )}
            </Card>
          </div>

          {/* RIGHT PANEL: Order Summary */}
          <div className="order-3 lg:col-span-3 lg:sticky lg:top-20">
            <Card className="p-5 space-y-4">
              <h2 className="text-base font-bold text-[#171717]">Order Summary</h2>

              <dl className="space-y-2 text-xs">
                <SummaryRow label="Material" value={design.product_material} />
                <SummaryRow label="Design" value={design.name} />
                <SummaryRow label="Shape" value={SHAPE_LABELS[selectedVariant?.shape ?? shape]} />
                <SummaryRow label="Colour" value={selectedVariant?.colour ?? colour} />
                <SummaryRow label="Finish" value={selectedVariant?.finish ?? finish} />
                <SummaryRow label="Pet Name" value={petNameDisplay || '—'} />
                <SummaryRow
                  label="Setup Mode"
                  value={
                    setupMode === 'GIFT'
                      ? 'Gift (Unclaimed)'
                      : setupMode === 'LATER'
                        ? 'Activate Later'
                        : selectedPet?.name || 'Not selected'
                  }
                />
                <div className="border-t border-[#171717/20] pt-2.5 space-y-1.5">
                  <SummaryRow label="Base price" value={formatINR(basePrice)} />
                  <SummaryRow
                    label="Design & finish"
                    value={variantExtra > 0 ? `+${formatINR(variantExtra)}` : 'Included'}
                  />
                </div>
              </dl>

              <div className="flex items-center justify-between border-t border-[#171717/20] pt-3">
                <span className="text-xs font-semibold text-[#524E45]">Quantity</span>
                <div className="inline-flex items-center gap-2 rounded-xl border border-[#171717/40] bg-[#F3EBD8] p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    className="rounded-lg p-1 hover:bg-white cursor-pointer"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="w-6 text-center text-sm font-bold">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    className="rounded-lg p-1 hover:bg-white cursor-pointer"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex items-baseline justify-between border-t border-[#171717/20] pt-3">
                <span className="text-sm font-bold text-[#171717]">Total</span>
                <span className="font-display text-2xl font-extrabold text-[#164E41]">
                  {formatINR(totalPrice)}
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                <Button
                  className="w-full"
                  size="lg"
                  isLoading={actionBusy === 'cart'}
                  disabled={Boolean(actionBusy)}
                  onClick={() => void handleAddToCart(false)}
                >
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                  Add to Cart
                </Button>
                <Button
                  variant="secondary"
                  className="w-full"
                  isLoading={actionBusy === 'buy'}
                  disabled={Boolean(actionBusy)}
                  onClick={() => void handleAddToCart(true)}
                >
                  Buy Now
                </Button>
                <p className="text-center text-[11px] font-medium text-[#524E45]">
                  Print-ready SVG artwork unlocks after payment is completed.
                </p>
              </div>

              <div className="rounded-xl bg-[#F3EBD8] p-3 text-[11px] leading-relaxed text-[#524E45] space-y-1">
                <p className="font-semibold text-[#171717] flex items-center gap-1.5">
                  <QrCode className="h-3.5 w-3.5 text-[#164E41]" aria-hidden="true" />
                  Manufacturing Info
                </p>
                <p>
                  {design.manufacturing_info ||
                    'Made to order using scan-tested Level-H QR artwork.'}
                </p>
                {design.stock_quantity > 0 && (
                  <div className="rounded-xl border border-[#164E41]/25 bg-[#F3EBD8]/70 p-3 text-[11px] leading-relaxed text-[#171717]">
                    <p className="font-bold text-[#164E41]">
                      Buy now. Activate whenever you&apos;re ready.
                    </p>
                    <p className="mt-0.5 text-[#524E45]">
                      Your Pawback tag comes with a one-time activation code. Set up your
                      pet&apos;s profile whenever it suits you — gift and participating store
                      purchases use the same activation process.{' '}
                      <Link to="/activate" className="font-semibold text-[#164E41] underline">
                        Learn how
                      </Link>
                    </p>
                  </div>
                )}

                <p className="text-[10px]">
                  Online prepaid checkout via Razorpay Standard Checkout (Test Mode).
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-[#524E45]">{label}</dt>
      <dd className="text-right font-semibold text-[#171717] truncate">{value}</dd>
    </div>
  )
}
