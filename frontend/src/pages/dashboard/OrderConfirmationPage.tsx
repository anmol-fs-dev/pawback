import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { Alert, Badge, Button, Card } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { getFulfilmentMeta, getPaymentStateMeta } from '@/features/payments/paymentBadges'
import { paymentsApi } from '@/features/payments/paymentsApi'
import { launchRazorpayCheckout } from '@/features/payments/runRazorpayCheckout'
import { triggerBlobDownload } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import { formatDateTime } from '@/lib/utils'

export function OrderConfirmationPage() {
  const { orderId } = useParams<{ orderId: string }>()
  const qc = useQueryClient()
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionInfo, setActionInfo] = useState<string | null>(null)

  const {
    data: order,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['payment-status', orderId],
    queryFn: () => paymentsApi.getStatus(orderId!),
    enabled: Boolean(orderId),
    staleTime: 0,
  })

  const handleRetry = async () => {
    if (!order) return
    setActionError(null)
    setActionInfo(null)
    setActionBusy(true)
    try {
      const rpOrder = await paymentsApi.createOrder({
        order_id: order.order_id,
        expected_total_paise: order.total_paise,
      })
      setActionBusy(false)
      await launchRazorpayCheckout(rpOrder, {
        onVerifying: () => {
          setActionBusy(true)
          setActionInfo('Verifying payment securely…')
        },
        onVerified: async (res) => {
          setActionBusy(false)
          setActionInfo(res.order.message)
          await qc.invalidateQueries({ queryKey: ['payment-status', order.order_id] })
          await qc.invalidateQueries({ queryKey: ['orders'] })
          await qc.invalidateQueries({ queryKey: ['cart'] })
        },
        onDismissed: () => {
          setActionBusy(false)
          setActionInfo('Checkout closed without paying. You can retry whenever you are ready.')
        },
        onFailed: async (msg) => {
          setActionBusy(false)
          setActionError(msg)
          await refetch()
        },
      })
    } catch (err) {
      setActionBusy(false)
      setActionError(
        err instanceof ApiError ? err.message : 'Unable to start payment retry right now.',
      )
    }
  }

  if (isLoading) return <LoadingState label="Checking verified order status…" />
  if (isError || !order) {
    return (
      <ErrorState
        message="Could not load payment status for this order."
        onRetry={() => refetch()}
      />
    )
  }

  const pMeta = getPaymentStateMeta(order.payment_state)
  const fMeta = getFulfilmentMeta(order.fulfilment_status)

  const icon =
    order.payment_state === 'captured' ? (
      <CheckCircle2 className="h-10 w-10 text-[#164E41]" aria-hidden="true" />
    ) : order.payment_state === 'authorized' || order.payment_state === 'pending' ? (
      <Clock className="h-10 w-10 text-[#FF9900]" aria-hidden="true" />
    ) : (
      <XCircle className="h-10 w-10 text-[#C91C18]" aria-hidden="true" />
    )

  const heading =
    order.payment_state === 'captured'
      ? 'Payment Verified — Order Confirmed!'
      : order.payment_state === 'authorized'
        ? 'Payment Authorized — Awaiting Capture'
        : order.payment_state === 'failed'
          ? 'Payment Not Completed'
          : order.payment_state === 'refunded'
            ? 'Payment Refunded'
            : 'Awaiting Payment Confirmation'

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/dashboard/orders"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#164E41] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to My Tag Orders
      </Link>

      <Card className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-col items-start gap-4 border-b border-[#171717]/15 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="rounded-2xl border-2 border-[#171717] bg-[#F3EBD8] p-3">{icon}</div>
            <div>
              <h1 className="font-display text-2xl font-extrabold text-[#171717]">{heading}</h1>
              <p className="mt-1 text-sm text-[#524E45]">{order.message}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge variant={pMeta.variant}>Payment: {pMeta.label}</Badge>
                <Badge variant={fMeta.variant}>Fulfilment: {fMeta.label}</Badge>
              </div>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#524E45]">
              Order {order.order_number}
            </p>
            <p className="font-display text-2xl font-extrabold text-[#164E41]">
              {formatINR(order.total_paise)}
            </p>
          </div>
        </div>

        {actionError && <Alert variant="error">{actionError}</Alert>}
        {actionInfo && <Alert variant="info">{actionInfo}</Alert>}

        <dl className="grid gap-3 rounded-2xl bg-[#F3EBD8]/70 p-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#524E45]">Created</dt>
            <dd className="mt-0.5 font-medium text-[#171717]">
              {formatDateTime(order.created_at)}
            </dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#524E45]">Verified Paid</dt>
            <dd className="mt-0.5 font-medium text-[#171717]">
              {order.paid_at ? formatDateTime(order.paid_at) : 'Not captured yet'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#524E45]">
              Razorpay Order Ref
            </dt>
            <dd className="mt-0.5 font-mono text-[#171717]">
              {order.razorpay_order_id ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="font-semibold uppercase tracking-wide text-[#524E45]">
              Razorpay Payment Ref
            </dt>
            <dd className="mt-0.5 font-mono text-[#171717]">
              {order.razorpay_payment_id ?? '—'}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="font-semibold uppercase tracking-wide text-[#524E45]">Delivery To</dt>
            <dd className="mt-0.5 font-medium text-[#171717]">
              {order.shipping_address_snapshot.full_name} •{' '}
              {order.shipping_address_snapshot.address_line1}
              {order.shipping_address_snapshot.address_line2
                ? `, ${order.shipping_address_snapshot.address_line2}`
                : ''}
              , {order.shipping_address_snapshot.city}, {order.shipping_address_snapshot.state}{' '}
              {order.shipping_address_snapshot.postal_code}
            </dd>
          </div>
        </dl>

        <div className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-[#171717]">
            Order Items
          </h2>
          {order.items.map((item) => {
            const snap = item.manufacturing_configuration_snapshot
            const cust = snap.customization
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F3EBD8] p-4 text-sm"
              >
                <div className="space-y-1">
                  <p className="font-bold text-[#171717]">
                    {snap.design_name} — {snap.product_material} × {item.quantity}
                  </p>
                  <p className="text-xs text-[#524E45]">
                    {(item.setup_mode ?? snap.setup_mode) === 'GIFT' ? (
                      <>
                        <strong>Gift Tag (Unclaimed)</strong> • Display:{' '}
                        <strong>{cust?.pet_name_display}</strong>
                      </>
                    ) : (item.setup_mode ?? snap.setup_mode) === 'LATER' ? (
                      <>
                        <strong>Activate Later (Unclaimed)</strong> • Display:{' '}
                        <strong>{cust?.pet_name_display}</strong>
                      </>
                    ) : (
                      <>
                        Pet: <strong>{snap.pet_name_registered || '—'}</strong> • Display:{' '}
                        <strong>{cust?.pet_name_display}</strong>
                      </>
                    )}{' '}
                    • {cust?.shape} / {cust?.colour} / {cust?.finish} • QR {snap.qr_token_masked}
                  </p>
                  {((item.setup_mode ?? snap.setup_mode) === 'LATER' ||
                    (item.setup_mode ?? snap.setup_mode) === 'GIFT') && (
                    <p className="text-[11px] font-medium text-[#164E41]">
                      {(item.setup_mode ?? snap.setup_mode) === 'GIFT'
                        ? 'Recipient scans the QR code on arrival and enters the concealed one-time activation code inside the sealed package. No buyer contact details are linked.'
                        : 'No rush — you can activate this tag later. When your package arrives, scan the QR code and enter the concealed one-time activation code on the inside card.'}{' '}
                      <Link to="/activate" className="font-bold underline">
                        Activation guide
                      </Link>
                    </p>
                  )}
                </div>
                {item.customization_id && order.payment_state === 'captured' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      const blob = await studioApi.fetchArtworkBlob(item.customization_id!)
                      triggerBlobDownload(blob, `${order.order_number}-artwork.svg`)
                    }}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Artwork SVG
                  </Button>
                ) : (
                  <Badge variant="neutral">Artwork unlocks after capture</Badge>
                )}
              </div>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          {order.can_retry && (
            <Button onClick={() => void handleRetry()} isLoading={actionBusy}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retry Payment ({formatINR(order.total_paise)})
            </Button>
          )}
          <Button variant="outline" onClick={() => void refetch()} disabled={actionBusy}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh Status
          </Button>
          <Link to="/dashboard/orders">
            <Button variant="ghost">View All Orders</Button>
          </Link>
          <Link to={`/contact?order=${encodeURIComponent(order.order_number)}`}>
            <Button variant="ghost">Need Help With This Order?</Button>
          </Link>
        </div>
      </Card>
    </div>
  )
}
