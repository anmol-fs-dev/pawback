import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Search } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { useAuth } from '@/features/auth/AuthContext'
import { adminApi } from '@/features/admin/adminApi'
import { getFulfilmentMeta, getPaymentStateMeta } from '@/features/payments/paymentBadges'
import { triggerBlobDownload } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { formatINR } from '@/types/admin'
import type { AdminOrderItemSummary } from '@/types/admin'
import { ApiError } from '@/types/auth'
import { formatDateTime } from '@/lib/utils'

const FULFILMENT_OPTIONS = [
  'production_queue',
  'in_production',
  'quality_check',
  'ready_to_dispatch',
  'dispatched',
  'delivered',
  'cancelled',
]

export function AdminOrdersPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'ADMIN'
  const qc = useQueryClient()

  const [search, setSearch] = useState('')
  const [paymentState, setPaymentState] = useState('')
  const [fulfilmentFilter, setFulfilmentFilter] = useState('')
  const [page, setPage] = useState(1)
  const [selectedOrder, setSelectedOrder] = useState<AdminOrderItemSummary | null>(null)
  const [nextStatus, setNextStatus] = useState('')
  const [reason, setReason] = useState('')
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-orders', search, paymentState, fulfilmentFilter, page],
    queryFn: () =>
      adminApi.listOrders({
        search: search.trim() || undefined,
        payment_state: paymentState || undefined,
        fulfilment_status: fulfilmentFilter || undefined,
        page,
        page_size: 20,
      }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ orderId, status, note }: { orderId: string; status: string; note?: string }) =>
      adminApi.updateOrderFulfilment(orderId, { fulfilment_status: status, reason: note }),
    onSuccess: (updated) => {
      setSelectedOrder(updated)
      setReason('')
      setFeedback({
        kind: 'success',
        text: `Updated ${updated.order_number} to ${updated.fulfilment_status.replace(/_/g, ' ')}.`,
      })
      void qc.invalidateQueries({ queryKey: ['admin-orders'] })
    },
    onError: (err) => {
      setFeedback({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update fulfilment status.',
      })
    },
  })

  const openOrder = (order: AdminOrderItemSummary) => {
    setSelectedOrder(order)
    setNextStatus(order.fulfilment_status)
    setReason('')
    setFeedback(null)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#171717]">Orders &amp; Fulfilment</h1>
        <p className="mt-1 text-sm text-[#524E45]">
          Review verified Razorpay orders, download print-ready SVG artwork, and advance production
          status.
        </p>
      </div>

      {feedback && (
        <Alert variant={feedback.kind === 'success' ? 'success' : 'error'}>{feedback.text}</Alert>
      )}

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#524E45]"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Search order #, Razorpay ID, email, or name…"
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter by payment state"
            value={paymentState}
            onChange={(e) => {
              setPaymentState(e.target.value)
              setPage(1)
            }}
            className="h-11 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] px-3 text-sm font-medium text-[#171717] md:col-span-3"
          >
            <option value="">All payment states</option>
            <option value="captured">Captured</option>
            <option value="authorized">Authorized</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
          <select
            aria-label="Filter by fulfilment status"
            value={fulfilmentFilter}
            onChange={(e) => {
              setFulfilmentFilter(e.target.value)
              setPage(1)
            }}
            className="h-11 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] px-3 text-sm font-medium text-[#171717] md:col-span-4"
          >
            <option value="">All fulfilment states</option>
            <option value="awaiting_payment">Awaiting Payment</option>
            {FULFILMENT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {isLoading && <LoadingState label="Loading orders…" />}
      {isError && <ErrorState message="Could not load admin orders." onRetry={() => refetch()} />}

      {data && data.items.length === 0 && (
        <EmptyState
          title="No orders match your filters"
          description="Customer orders appear here as soon as Razorpay checkout is initiated."
        />
      )}

      {data && data.items.length > 0 && (
        <div className="grid gap-6 xl:grid-cols-12 xl:items-start">
          {/* Orders Table */}
          <div className="space-y-3 xl:col-span-7">
            {data.items.map((order) => {
              const pMeta = getPaymentStateMeta(order.payment_state)
              const fMeta = getFulfilmentMeta(order.fulfilment_status)
              const isSelected = selectedOrder?.id === order.id
              return (
                <Card
                  key={order.id}
                  className={`cursor-pointer p-4 transition-all ${
                    isSelected ? 'border-[#0868C5] bg-white shadow-editorial' : 'hover:bg-white'
                  }`}
                  onClick={() => openOrder(order)}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-extrabold text-[#171717]">
                          {order.order_number}
                        </span>
                        <Badge variant={pMeta.variant}>{pMeta.label}</Badge>
                        <Badge variant={fMeta.variant}>{fMeta.label}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#524E45]">
                        {order.owner_name} ({order.owner_email}) • {formatDateTime(order.created_at)}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono text-[#524E45]">
                        {order.items.length} item(s) • {order.payments.length} payment attempt(s)
                      </p>
                    </div>
                    <span className="font-display text-lg font-extrabold text-[#164E41]">
                      {formatINR(order.total_paise)}
                    </span>
                  </div>
                </Card>
              )
            })}

            {data.total_pages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs font-semibold text-[#524E45]">
                <span>
                  Page {data.page} of {data.total_pages} ({data.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= data.total_pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Detail & Fulfilment Panel */}
          <div className="xl:col-span-5">
            {!selectedOrder ? (
              <Card className="p-6 text-center text-sm text-[#524E45]">
                Select an order to view shipping details, print-ready SVG artwork, and payment
                attempt history.
              </Card>
            ) : (
              <Card className="space-y-5 p-5">
                <div className="border-b border-[#171717]/15 pb-3">
                  <h2 className="font-display text-xl font-extrabold text-[#171717]">
                    {selectedOrder.order_number}
                  </h2>
                  <p className="text-xs text-[#524E45]">
                    {selectedOrder.owner_name} • {selectedOrder.owner_email}
                  </p>
                </div>

                {/* Shipping Snapshot */}
                <div className="rounded-xl bg-[#F3EBD8] p-3 text-xs space-y-0.5">
                  <p className="font-extrabold uppercase tracking-wider text-[#171717]">
                    Shipping Address
                  </p>
                  <p>{selectedOrder.shipping_address_snapshot.full_name}</p>
                  <p>{selectedOrder.shipping_address_snapshot.phone}</p>
                  <p>
                    {selectedOrder.shipping_address_snapshot.address_line1}
                    {selectedOrder.shipping_address_snapshot.address_line2
                      ? `, ${selectedOrder.shipping_address_snapshot.address_line2}`
                      : ''}
                  </p>
                  <p>
                    {selectedOrder.shipping_address_snapshot.city},{' '}
                    {selectedOrder.shipping_address_snapshot.state}{' '}
                    {selectedOrder.shipping_address_snapshot.postal_code}
                  </p>
                  {selectedOrder.notes && (
                    <p className="pt-1 italic text-[#524E45]">Note: {selectedOrder.notes}</p>
                  )}
                </div>

                {/* Items + Artwork Download */}
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#171717]">
                    Manufacturing Items
                  </p>
                  {selectedOrder.items.map((item) => {
                    const snap = item.manufacturing_configuration_snapshot
                    const c = snap.customization
                    return (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#171717]/15 bg-white p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-[#171717]">
                            {snap.design_name} — {snap.product_material} × {item.quantity}
                          </p>
                          <p className="text-[#524E45]">
                            Pet: {snap.pet_name_registered} • Display: {c?.pet_name_display} •{' '}
                            {c?.shape}/{c?.colour}/{c?.finish} • QR {snap.qr_token_masked}
                          </p>
                        </div>
                        {item.customization_id && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const blob = await studioApi.fetchArtworkBlob(item.customization_id!)
                              triggerBlobDownload(blob, `${selectedOrder.order_number}-artwork.svg`)
                            }}
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            SVG
                          </Button>
                        )}
                      </div>
                    )
                  })}
                </div>

                {/* Full Payment Attempts Audit Trail */}
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#171717]">
                    Payment Attempts ({selectedOrder.payments.length})
                  </p>
                  {selectedOrder.payments.length === 0 ? (
                    <p className="text-xs text-[#524E45]">No gateway attempts recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedOrder.payments.map((p) => {
                        const meta = getPaymentStateMeta(p.status)
                        return (
                          <div
                            key={p.id}
                            className="rounded-xl border border-[#171717]/15 bg-[#F3EBD8]/60 p-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                              <span className="font-mono text-[11px]">
                                {p.razorpay_payment_id ?? 'awaiting payment id'}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#524E45]">
                              {formatINR(p.amount_paise)} • Sig verified:{' '}
                              {p.signature_verified ? 'Yes' : 'No'}
                              {p.method ? ` • ${p.method}` : ''}
                            </p>
                            {p.failure_reason && (
                              <p className="mt-0.5 text-[11px] text-[#C91C18]">
                                {p.failure_code ? `${p.failure_code}: ` : ''}
                                {p.failure_reason}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Fulfilment Status Controls (ADMIN only) */}
                {isAdmin && (
                  <div className="space-y-3 border-t border-[#171717]/15 pt-4">
                    <Label htmlFor="admin-fulfilment-select">Update Fulfilment Status</Label>
                    <select
                      id="admin-fulfilment-select"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="h-11 w-full rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] px-3 text-sm font-medium text-[#171717]"
                    >
                      <option value="awaiting_payment">Awaiting Payment</option>
                      {FULFILMENT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        </option>
                      ))}
                    </select>
                    <Input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Optional customer note / tracking reference"
                    />
                    <Button
                      className="w-full"
                      isLoading={updateMutation.isPending}
                      disabled={nextStatus === selectedOrder.fulfilment_status}
                      onClick={() =>
                        updateMutation.mutate({
                          orderId: selectedOrder.id,
                          status: nextStatus,
                          note: reason.trim() || undefined,
                        })
                      }
                    >
                      Save Fulfilment Update
                    </Button>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
