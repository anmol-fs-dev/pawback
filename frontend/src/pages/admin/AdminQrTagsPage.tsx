import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Badge, Button, Card, Input } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDateTime } from '@/lib/utils'
import { ApiError } from '@/types/auth'
import type { QRTagStatus } from '@/types/qr'

const variantMap: Record<QRTagStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  UNCLAIMED: 'warning',
  ACTIVE: 'success',
  INACTIVE: 'warning',
  SUSPENDED: 'warning',
  REVOKED: 'danger',
  REPLACED: 'neutral',
  RETIRED: 'neutral',
}

export function AdminQrTagsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<QRTagStatus | ''>('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const isAdmin = user?.role === 'ADMIN'

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-qr-tags', { search, status }],
    queryFn: () =>
      adminApi.listQrTags({
        search: search || undefined,
        status: status || undefined,
        page_size: 30,
      }),
  })

  const revokeMutation = useMutation({
    mutationFn: (tagId: string) => adminApi.revokeQrTag(tagId, 'Revoked via admin console'),
    onSuccess: () => {
      setErrorMsg(null)
      qc.invalidateQueries({ queryKey: ['admin-qr-tags'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to revoke tag.'),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">QR Tags</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Tokens are masked in administrative listings per PRD §7.35.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            placeholder="Search pet, label, email…"
            className="w-60"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="h-11 rounded-xl border border-[#171717/40] bg-white px-3 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value as QRTagStatus | '')}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="REVOKED">Revoked</option>
            <option value="REPLACED">Replaced</option>
          </select>
        </div>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
      {isLoading && <LoadingState label="Loading QR tags…" />}
      {isError && <ErrorState message="Could not load QR tags." onRetry={() => refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState title="No QR tags found" description="No tags match your filters." />
      )}

      {data && data.items.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#171717/20] bg-[#F3EBD8] text-xs font-semibold uppercase tracking-wider text-[#524E45]">
                <tr>
                  <th className="px-5 py-3.5">Masked Token</th>
                  <th className="px-5 py-3.5">Pet</th>
                  <th className="px-5 py-3.5">Owner</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Created</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717/20]">
                {data.items.map((tag) => (
                  <tr key={tag.id} className="hover:bg-[#F3EBD8]/60">
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#171717]">
                      {tag.masked_token}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#171717]">{tag.pet_name}</p>
                      <p className="text-xs text-[#524E45]">{tag.label || 'QR Tag'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#524E45]">{tag.owner_email}</td>
                    <td className="px-5 py-3.5">
                      <Badge variant={variantMap[tag.status]}>{tag.status}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#524E45] whitespace-nowrap">
                      {formatDateTime(tag.created_at)}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        {tag.status === 'ACTIVE' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={revokeMutation.isPending}
                            onClick={() => revokeMutation.mutate(tag.id)}
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span className="text-xs text-[#524E45]">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
