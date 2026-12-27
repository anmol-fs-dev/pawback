import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, ExternalLink, Package, RotateCcw } from 'lucide-react'
import { Alert, Badge, Button, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { getFulfilmentMeta, getPaymentStateMeta } from '@/features/payments/paymentBadges'
import { paymentsApi } from '@/features/payments/paymentsApi'
import { launchRazorpayCheckout } from '@/features/payments/runRazorpayCheckout'
import { triggerBlobDownload } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import { formatDateTime } from '@/lib/utils'

export function OrdersPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [retryingOrderId, setRetryingOrderId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionInfo, setActionInfo] = useState<string | null>(null)

  const { data: orders, isLoading, isError, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: () => studioApi.listOrders(),
  })

  const handleRetryPayment = async (orderId: string, totalPaise: number) => {
    setActionError(null)
    setActionInfo(null)
    setRetryingOrderId(orderId)
    try {
      const rpOrder = await paymentsApi.createOrder({
        order_id: orderId,
        expected_total_paise: totalPaise,
      })
      setRetryingOrderId(null)
      await launchRazorpayCheckout(rpOrder, {
        onVerifying: () => {
          setRetryingOrderId(orderId)
          setActionInfo('Verifying payment securely…')
        },
        onVerified: (result) => {
          setRetryingOrderId(null)
          qc.invalidateQueries({ queryKey: ['orders'] })
          qc.invalidateQueries({ queryKey: ['cart'] })
          navigate(`/dashboard/orders/${result.order.order_id}`)
        },
        onDismissed: () => {
          setRetryingOrderId(null)
          setActionInfo('Checkout closed before paying. No duplicate order was created.')
        },
        onFailed: (msg) => {
          setRetryingOrderId(null)
          setActionError(msg)
          void refetch()
        },
      })
    } catch (err) {
      setRetryingOrderId(null)
      setActionError(err instanceof ApiError ? err.message : 'Unable to retry payment right now.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">My Tag Orders</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Each order preserves an immutable manufacturing snapshot of your customized design.
          </p>
        </div>
        <Link to="/products">
          <Button size="sm">Design New Tag</Button>
        </Link>
      </div>

      {actionError && <Alert variant="error">{actionError}</Alert>}
      {actionInfo && <Alert variant="info">{actionInfo}</Alert>}

      {isLoading && <LoadingState label="Loading orders…" />}
      {isError && <ErrorState message="Unable to load your orders." onRetry={() => refetch()} />}

      {orders && orders.length === 0 && (
        <EmptyState
          title="No orders yet"
          description="Customise a QR collar tag for your pet and complete checkout."
          action={
            <Link to="/products">
              <Button>
                <Package className="h-4 w-4" aria-hidden="true" />
                Browse Tag Designs
              </Button>
            </Link>
          }
        />
      )}

      {orders && orders.length > 0 && (
        <div className="space-y-4">
          {orders.map((order) => {
            const pMeta = getPaymentStateMeta(order.payment_state)
            const fMeta = getFulfilmentMeta(order.fulfilment_status)
            const canRetry =
              order.payment_state === 'pending' || order.payment_state === 'failed'
            const isCaptured = order.payment_state === 'captured'

            return (
              <Card key={order.id} className="space-y-4 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#171717]/20 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg font-extrabold text-[#171717]">
                        {order.order_number}
                      </h2>
                      <Badge variant={pMeta.variant}>{pMeta.label}</Badge>
                      <Badge variant={fMeta.variant}>{fMeta.label}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#524E45]">
                      Placed {formatDateTime(order.created_at)} • Shipping to{' '}
                      {order.shipping_address_snapshot.city},{' '}
                      {order.shipping_address_snapshot.state}
                    </p>
                  </div>
                  <span className="font-display text-xl font-extrabold text-[#164E41]">
                    {formatINR(order.total_paise)}
                  </span>
                </div>

                <div className="space-y-3">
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
                            Pet: <strong>{snap.pet_name_registered}</strong> • Display:{' '}
                            <strong>{cust?.pet_name_display}</strong> • {cust?.shape} /{' '}
                            {cust?.colour} / {cust?.finish} • QR {snap.qr_token_masked}
                          </p>
                        </div>
                        {item.customization_id && isCaptured ? (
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

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Link to={`/dashboard/orders/${order.id}`}>
                    <Button variant="outline" size="sm">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Order Status
                    </Button>
                  </Link>
                  {canRetry && (
                    <Button
                      size="sm"
                      isLoading={retryingOrderId === order.id}
                      onClick={() => void handleRetryPayment(order.id, order.total_paise)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry Payment
                    </Button>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
