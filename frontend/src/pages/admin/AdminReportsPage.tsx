import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, MapPin, Phone } from 'lucide-react'
import { Alert, Badge, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { formatDateTime } from '@/lib/utils'
import { ApiError } from '@/types/auth'
import type { FoundReportStatus } from '@/types/recovery'

const badgeVariant: Record<FoundReportStatus, 'danger' | 'warning' | 'success' | 'neutral'> = {
  NEW: 'danger',
  CONTACTED: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
  SPAM: 'neutral',
}

export function AdminReportsPage() {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<FoundReportStatus | ''>('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-reports', statusFilter],
    queryFn: () => adminApi.listReports({ status: statusFilter || undefined, page_size: 30 }),
  })

  const moderateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: FoundReportStatus }) =>
      adminApi.moderateReport(id, status),
    onSuccess: () => {
      setErrorMsg(null)
      qc.invalidateQueries({ queryKey: ['admin-reports'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update report.'),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Recovery Reports</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Review and moderate found-pet submissions across the platform.
          </p>
        </div>
        <select
          className="h-11 rounded-xl border border-[#171717/40] bg-white px-3 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as FoundReportStatus | '')}
        >
          <option value="">All statuses</option>
          <option value="NEW">NEW</option>
          <option value="CONTACTED">CONTACTED</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="CLOSED">CLOSED</option>
          <option value="SPAM">SPAM</option>
        </select>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
      {isLoading && <LoadingState label="Loading recovery reports…" />}
      {isError && <ErrorState message="Could not load reports." onRetry={() => refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState title="No found-pet reports" description="Reports submitted by finders appear here." />
      )}

      {data && data.items.length > 0 && (
        <div className="space-y-4">
          {data.items.map((rep) => (
            <Card key={rep.id} className="p-5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-[#171717]">
                      {rep.pet_name} — reported by {rep.finder_name}
                    </h2>
                    <Badge variant={badgeVariant[rep.status]}>{rep.status}</Badge>
                  </div>
                  <p className="text-xs text-[#524E45]">
                    Owner: {rep.owner_email} • {formatDateTime(rep.created_at)}
                  </p>
                </div>
                <select
                  className="h-9 rounded-lg border border-[#171717/40] bg-white px-2.5 text-xs font-semibold"
                  value={rep.status}
                  disabled={moderateMutation.isPending}
                  onChange={(e) =>
                    moderateMutation.mutate({
                      id: rep.id,
                      status: e.target.value as FoundReportStatus,
                    })
                  }
                >
                  <option value="NEW">NEW</option>
                  <option value="CONTACTED">CONTACTED</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="CLOSED">CLOSED</option>
                  <option value="SPAM">SPAM</option>
                </select>
              </div>
              <p className="rounded-xl bg-[#F3EBD8] p-3 text-sm text-[#171717]">{rep.message}</p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#524E45]">
                <span className="inline-flex items-center gap-1 font-medium text-[#164E41]">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {rep.finder_phone}
                </span>
                {rep.location_description && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {rep.location_description}
                  </span>
                )}
                {rep.latitude !== null && rep.longitude !== null && (
                  <a
                    href={`https://www.google.com/maps?q=${rep.latitude},${rep.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0868C5] hover:underline"
                  >
                    Map
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
