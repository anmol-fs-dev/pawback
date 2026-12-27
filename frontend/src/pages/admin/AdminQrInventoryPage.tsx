import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, QrCode, Search, ShieldAlert } from 'lucide-react'
import { Alert, Badge, Button, Card, Input } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { activationApi } from '@/features/activation/activationApi'
import { useAuth } from '@/features/auth/AuthContext'
import type {
  AdminQRInventoryItem,
  QRInventoryStatus,
  QRSalesChannel,
} from '@/types/activation'
import { ApiError } from '@/types/auth'
import type { QRTagStatus } from '@/types/qr'

const STATUS_OPTIONS: QRTagStatus[] = [
  'UNCLAIMED',
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'REVOKED',
  'REPLACED',
  'RETIRED',
]
const INVENTORY_OPTIONS: QRInventoryStatus[] = [
  'AVAILABLE',
  'ALLOCATED',
  'SOLD',
  'RETURNED',
  'BLOCKED',
]
const CHANNEL_OPTIONS: QRSalesChannel[] = [
  'ONLINE',
  'ONLINE_LATER',
  'GIFT',
  'RETAIL',
  'PARTNER',
]

export function AdminQrInventoryPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const isAdmin = user?.role === 'ADMIN'

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<QRTagStatus | ''>('')
  const [invFilter, setInvFilter] = useState<QRInventoryStatus | ''>('')
  const [channelFilter, setChannelFilter] = useState<QRSalesChannel | ''>('')
  const [page, setPage] = useState(1)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-qr-inventory', search, statusFilter, invFilter, channelFilter, page],
    queryFn: () =>
      activationApi.adminListInventory({
        search: search.trim() || undefined,
        status: statusFilter,
        inventory_status: invFilter,
        sales_channel: channelFilter,
        page,
        page_size: 25,
      }),
  })

  const updateMutation = useMutation({
    mutationFn: ({
      tagId,
      status,
      inventory_status,
    }: {
      tagId: string
      status?: QRTagStatus
      inventory_status?: QRInventoryStatus
    }) =>
      activationApi.adminUpdateTagState(tagId, {
        status,
        inventory_status,
        reason: 'Updated from Admin QR Inventory Console',
      }),
    onSuccess: (updated: AdminQRInventoryItem) => {
      setErrorMsg(null)
      setFeedback(`Updated tag ${updated.serial_number}.`)
      qc.invalidateQueries({ queryKey: ['admin-qr-inventory'] })
    },
    onError: (err) => {
      setFeedback(null)
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update tag state.')
    },
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-editorial text-3xl uppercase text-[#171717]">QR Tag Inventory</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Track activation state separately from inventory status across online, gift, and retail
            channels. Claim codes are never stored in plaintext or exposed here.
          </p>
        </div>
        <Badge variant="default">Total Tags: {data?.total ?? '—'}</Badge>
      </div>

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-3.5 h-4 w-4 text-[#524E45]" aria-hidden="true" />
            <Input
              aria-label="Search inventory"
              placeholder="Serial, pet, email, batch…"
              className="pl-9"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <select
            aria-label="Filter by activation status"
            className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as QRTagStatus | '')
              setPage(1)
            }}
          >
            <option value="">All Activation States</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by inventory status"
            className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
            value={invFilter}
            onChange={(e) => {
              setInvFilter(e.target.value as QRInventoryStatus | '')
              setPage(1)
            }}
          >
            <option value="">All Inventory States</option>
            {INVENTORY_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by sales channel"
            className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
            value={channelFilter}
            onChange={(e) => {
              setChannelFilter(e.target.value as QRSalesChannel | '')
              setPage(1)
            }}
          >
            <option value="">All Channels</option>
            {CHANNEL_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {isLoading ? (
        <LoadingState label="Loading QR inventory…" />
      ) : isError || !data ? (
        <ErrorState message="Could not load QR inventory." onRetry={() => refetch()} />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b-2 border-[#171717] bg-[#FFD000]/40 uppercase tracking-wider text-[#171717]">
              <tr>
                <th className="px-4 py-3">Serial / Token</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Batch / Partner</th>
                <th className="px-4 py-3">Pet / Owner</th>
                <th className="px-4 py-3">Activation</th>
                <th className="px-4 py-3">Inventory</th>
                <th className="px-4 py-3">Security</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171717]/10">
              {data.items.map((item) => (
                <tr key={item.id} className="hover:bg-[#F3EBD8]/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-mono font-bold text-[#164E41]">
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.serial_number}
                    </div>
                    <div className="font-mono text-[11px] text-[#524E45]">
                      {item.public_token_masked}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="neutral">{item.sales_channel}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#171717]">{item.batch_code ?? '—'}</div>
                    <div className="text-[11px] text-[#524E45]">
                      {item.allocated_partner ?? item.design_name ?? '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#171717]">{item.pet_name ?? 'Unclaimed'}</div>
                    <div className="text-[11px] text-[#524E45]">{item.owner_email ?? '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <select
                        aria-label={`Activation status for ${item.serial_number}`}
                        className="rounded-lg border border-[#171717]/30 bg-white px-2 py-1 text-[11px] font-semibold"
                        value={item.status}
                        onChange={(e) =>
                          updateMutation.mutate({
                            tagId: item.id,
                            status: e.target.value as QRTagStatus,
                          })
                        }
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge variant={item.status === 'ACTIVE' ? 'success' : 'neutral'}>
                        {item.status}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin ? (
                      <select
                        aria-label={`Inventory status for ${item.serial_number}`}
                        className="rounded-lg border border-[#171717]/30 bg-white px-2 py-1 text-[11px] font-semibold"
                        value={item.inventory_status}
                        onChange={(e) =>
                          updateMutation.mutate({
                            tagId: item.id,
                            inventory_status: e.target.value as QRInventoryStatus,
                          })
                        }
                      >
                        {INVENTORY_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge variant="neutral">{item.inventory_status}</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {item.is_locked ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#C91C18]">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Locked ({item.failed_claim_attempts})
                      </span>
                    ) : item.failed_claim_attempts > 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#FF9900]">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.failed_claim_attempts} fails
                      </span>
                    ) : (
                      <span className="text-[#524E45]">OK</span>
                    )}
                  </td>
                </tr>
              ))}
              {data.items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#524E45]">
                    No QR tags match your current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {data.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-[#171717]/15 px-4 py-3 text-xs">
              <span className="text-[#524E45]">
                Page {data.page} of {data.total_pages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
