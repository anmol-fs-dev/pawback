import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Lock, Minus, Plus, RotateCcw, ShoppingBag, Trash2 } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { useAuth } from '@/features/auth/AuthContext'
import { paymentsApi } from '@/features/payments/paymentsApi'
import { launchRazorpayCheckout } from '@/features/payments/runRazorpayCheckout'
import { studioApi } from '@/features/studio/studioApi'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import type { CreatePaymentOrderResponse } from '@/types/studio'

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `pb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function hashCartSignature(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function isValidIndianPhone(raw: string): boolean {
  let digits = raw.replace(/[\s\-()]/g, '')
  if (digits.startsWith('+91')) digits = digits.slice(3)
  else if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2)
  return /^[6-9][0-9]{9}$/.test(digits)
}

export function CartPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [fullName, setFullName] = useState(user?.full_name ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [address1, setAddress1] = useState('')
  const [address2, setAddress2] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [postalCode, setPostalCode] = useState('')
  const [notes, setNotes] = useState('')

  const [phase, setPhase] = useState<'idle' | 'creating' | 'verifying' | 'cancelled' | 'failed'>(
    'idle',
  )
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)
  const [pendingOrder, setPendingOrder] = useState<CreatePaymentOrderResponse | null>(null)
  const [idempotencySeed, setIdempotencySeed] = useState(() => generateIdempotencyKey())

  const { data: cart, isLoading, isError, refetch } = useQuery({
    queryKey: ['cart'],
    queryFn: () => studioApi.getCart(),
  })

  // Reset idempotency key only if cart items or quantities actually change.
  const cartSignature = useMemo(
    () =>
      (cart?.items ?? [])
        .map((i) => `${i.customization.id}:${i.quantity}:${i.line_total_paise}`)
        .join('|'),
    [cart],
  )
  const idempotencyKey = useMemo(
    () => `${idempotencySeed}:${hashCartSignature(cartSignature)}`,
    [idempotencySeed, cartSignature],
  )

  const qtyMutation = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) =>
      studioApi.updateCartItem(id, quantity),
    onSuccess: (next) => {
      qc.setQueryData(['cart'], next)
      setPendingOrder(null)
      setIdempotencySeed(generateIdempotencyKey())
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update cart.'),
  })

  const removeMutation = useMutation({
    mutationFn: (id: string) => studioApi.removeCartItem(id),
    onSuccess: (next) => {
      qc.setQueryData(['cart'], next)
      setPendingOrder(null)
      setIdempotencySeed(generateIdempotencyKey())
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to remove item.'),
  })

  const openCheckout = async (existingOrderId?: string) => {
    if (!cart) return
    setErrorMsg(null)
    setInfoMsg(null)
    setPhase('creating')

    try {
      const orderResp = existingOrderId
        ? await paymentsApi.createOrder({
            order_id: existingOrderId,
            expected_total_paise: pendingOrder?.amount_paise,
          })
        : await paymentsApi.createOrder({
            shipping_address: {
              full_name: fullName.trim(),
              phone: phone.trim(),
              address_line1: address1.trim(),
              address_line2: address2.trim() || undefined,
              city: city.trim(),
              state: stateName.trim(),
              postal_code: postalCode.trim(),
              country: 'India',
            },
            notes: notes.trim() || undefined,
            idempotency_key: idempotencyKey,
            expected_total_paise: cart.total_paise,
          })

      setPendingOrder(orderResp)
      setPhase('idle')

      await launchRazorpayCheckout(orderResp, {
        onVerifying: () => {
          setPhase('verifying')
          setInfoMsg('Verifying your payment securely with Pawback…')
        },
        onVerified: (result) => {
          qc.invalidateQueries({ queryKey: ['cart'] })
          qc.invalidateQueries({ queryKey: ['orders'] })
          if (result.captured) {
            navigate(`/dashboard/orders/${result.order.order_id}`, { replace: true })
          } else if (result.order.payment_state === 'authorized') {
            navigate(`/dashboard/orders/${result.order.order_id}`, { replace: true })
          } else {
            setPhase('failed')
            setInfoMsg(null)
            setErrorMsg(result.order.message)
          }
        },
        onDismissed: (ord) => {
          qc.invalidateQueries({ queryKey: ['orders'] })
          setPendingOrder(ord)
          setPhase('cancelled')
          setInfoMsg(
            `Checkout closed before payment. Order ${ord.order_number} is saved as awaiting payment — you can retry safely without creating a duplicate order.`,
          )
        },
        onFailed: (msg, ord) => {
          qc.invalidateQueries({ queryKey: ['orders'] })
          setPendingOrder(ord)
          setPhase('failed')
          setInfoMsg(null)
          setErrorMsg(msg)
        },
      })
    } catch (err) {
      setPhase('failed')
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Could not start checkout right now. Please try again.',
      )
    }
  }

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setInfoMsg(null)
    if (
      !fullName.trim() ||
      !phone.trim() ||
      !address1.trim() ||
      !city.trim() ||
      !stateName.trim() ||
      !postalCode.trim()
    ) {
      setErrorMsg('Please complete all required shipping address fields.')
      return
    }
    if (!isValidIndianPhone(phone.trim())) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number.')
      return
    }
    if (!/^[1-9][0-9]{5}$/.test(postalCode.trim())) {
      setErrorMsg('Please enter a valid 6-digit Indian PIN code.')
      return
    }
    void openCheckout(pendingOrder?.order_id)
  }

  if (isLoading) return <LoadingState label="Loading your cart…" />
  if (isError || !cart) {
    return <ErrorState message="Could not load cart." onRetry={() => refetch()} />
  }

  const busy = phase === 'creating' || phase === 'verifying'

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">Your Tag Cart</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Saved customizations persist across sessions with exact pet QR links.
          </p>
        </div>
        <Link to="/products">
          <Button variant="outline" size="sm">
            Design Another Tag
          </Button>
        </Link>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
      {infoMsg && <Alert variant="info">{infoMsg}</Alert>}

      {cart.items.length === 0 ? (
        <EmptyState
          title="Your cart is empty"
          description="Pick a material and personalise a collar tag with your pet’s real QR code."
          action={
            <Link to="/products">
              <Button>
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                Explore Tag Designs
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Items */}
          <div className="space-y-4 lg:col-span-7">
            {cart.items.map((item) => {
              const c = item.customization
              const cd = c.customization_data
              return (
                <Card key={item.id} className="p-5">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div className="mx-auto shrink-0 rounded-xl bg-[#F3EBD8] p-2 sm:mx-0">
                      <TagPreviewCanvas
                        compact
                        shape={cd.shape}
                        colourHex={cd.colour_hex}
                        finish={cd.finish}
                        petName={cd.pet_name_display}
                        font={cd.font}
                        decoration={cd.decoration}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display text-lg font-extrabold text-[#171717]">
                            {c.design_name}
                          </h2>
                          <p className="text-xs font-medium text-[#0868C5]">
                            {c.product_material} •{' '}
                            {c.setup_mode === 'GIFT'
                              ? 'Gift (Unclaimed)'
                              : c.setup_mode === 'LATER'
                                ? 'Activate Later'
                                : `For ${c.pet_name || 'Your Pet'}`}
                          </p>
                        </div>
                        <span className="font-display text-lg font-extrabold text-[#164E41]">
                          {formatINR(item.line_total_paise)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <Badge variant="neutral">{cd.shape}</Badge>
                        <Badge variant="neutral">{cd.colour}</Badge>
                        <Badge variant="neutral">{cd.finish}</Badge>
                        <Badge variant="default">Name: {cd.pet_name_display}</Badge>
                      </div>

                      <p className="font-mono text-[11px] text-[#524E45]">
                        QR token: ••••{c.qr_public_token.slice(-4)}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[#171717]/40 bg-[#F3EBD8] p-1">
                          <button
                            type="button"
                            disabled={item.quantity <= 1 || qtyMutation.isPending || busy}
                            onClick={() =>
                              qtyMutation.mutate({ id: item.id, quantity: item.quantity - 1 })
                            }
                            className="cursor-pointer rounded-lg p-1 hover:bg-white disabled:opacity-40"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="w-6 text-center text-sm font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            disabled={item.quantity >= 20 || qtyMutation.isPending || busy}
                            onClick={() =>
                              qtyMutation.mutate({ id: item.id, quantity: item.quantity + 1 })
                            }
                            className="cursor-pointer rounded-lg p-1 hover:bg-white disabled:opacity-40"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium text-[#524E45]">
                            Print artwork unlocks after payment capture
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-[#C91C18] hover:bg-[#FCE5E4]"
                            disabled={removeMutation.isPending || busy}
                            onClick={() => removeMutation.mutate(item.id)}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              )
            })}
          </div>

          {/* Checkout / Shipping Snapshot */}
          <Card className="space-y-5 p-6 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#171717]">Shipping &amp; Secure Checkout</h2>
              <Badge variant="warning">Test Mode</Badge>
            </div>

            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#524E45]">Subtotal ({cart.item_count} items)</dt>
                <dd className="font-semibold">{formatINR(cart.subtotal_paise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#524E45]">
                  Shipping{' '}
                  <span className="text-[11px]">
                    (free ≥ {formatINR(cart.free_shipping_threshold_paise)})
                  </span>
                </dt>
                <dd className="font-semibold">
                  {cart.shipping_paise === 0 ? 'FREE' : formatINR(cart.shipping_paise)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#171717]/20 pt-3 text-base font-extrabold text-[#164E41]">
                <dt>Total (verified server-side)</dt>
                <dd>{formatINR(cart.total_paise)}</dd>
              </div>
            </dl>

            <Alert variant="info" className="text-xs">
              Online prepaid checkout via <strong>Razorpay Standard Checkout (Test Mode)</strong>.
              Orders enter production only after server-side signature &amp; capture verification.
              Cash on Delivery is not available.
            </Alert>

            <form onSubmit={handleCheckout} className="space-y-3" noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="ship-name">Full name *</Label>
                  <Input
                    id="ship-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ship-phone">Phone *</Label>
                  <Input
                    id="ship-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={busy}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ship-addr1">Address line 1 *</Label>
                <Input
                  id="ship-addr1"
                  value={address1}
                  onChange={(e) => setAddress1(e.target.value)}
                  disabled={busy}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ship-addr2">Address line 2</Label>
                <Input
                  id="ship-addr2"
                  value={address2}
                  onChange={(e) => setAddress2(e.target.value)}
                  disabled={busy}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="ship-city">City *</Label>
                  <Input
                    id="ship-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ship-state">State *</Label>
                  <Input
                    id="ship-state"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ship-pin">PIN code *</Label>
                  <Input
                    id="ship-pin"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    disabled={busy}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ship-notes">Order notes (optional)</Label>
                <Input
                  id="ship-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={busy}
                />
              </div>

              <p className="text-[11px] text-[#524E45]">{cart.manufacturing_lead_time_text}</p>

              <Button type="submit" size="lg" className="w-full" isLoading={busy}>
                {phase === 'verifying' ? (
                  'Verifying Payment…'
                ) : pendingOrder ? (
                  <>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Retry Payment ({formatINR(pendingOrder.amount_paise)})
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    Pay Securely with Razorpay
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>

              {pendingOrder && (
                <p className="text-center text-xs text-[#524E45]">
                  Pending order:{' '}
                  <Link
                    to={`/dashboard/orders/${pendingOrder.order_id}`}
                    className="font-semibold text-[#164E41] underline"
                  >
                    {pendingOrder.order_number}
                  </Link>
                </p>
              )}
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}
