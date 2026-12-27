import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  ArrowLeft,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  QrCode,
} from 'lucide-react'
import { Alert, Badge, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { petsApi } from '@/features/pets/petsApi'
import { PetStatusBadge } from '@/features/pets/PetStatusBadge'
import { recoveryApi } from '@/features/recovery/recoveryApi'
import { formatDateTime } from '@/lib/utils'
import { ApiError } from '@/types/auth'
import type { FoundReportStatus, ScanEventType } from '@/types/recovery'
import { useState } from 'react'

const reportBadgeVariant: Record<
  FoundReportStatus,
  'danger' | 'warning' | 'success' | 'neutral'
> = {
  NEW: 'danger',
  CONTACTED: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
  SPAM: 'neutral',
}

const eventLabel: Record<ScanEventType, string> = {
  SCAN: 'QR Tag Scanned',
  CALL_CLICK: 'Call Owner Clicked',
  WHATSAPP_CLICK: 'WhatsApp Button Clicked',
  FOUND_FORM_OPEN: 'Found Report Form Opened',
}

export function PetRecoveryPage() {
  const { id: petId = '' } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: pet, isLoading: petLoading } = useQuery({
    queryKey: ['pet', petId],
    queryFn: () => petsApi.get(petId),
    enabled: Boolean(petId),
  })

  const {
    data: scans,
    isLoading: scansLoading,
    isError: scansError,
    refetch: refetchScans,
  } = useQuery({
    queryKey: ['pet-scans', petId],
    queryFn: () => recoveryApi.getScans(petId),
    enabled: Boolean(petId),
  })

  const {
    data: reports,
    isLoading: reportsLoading,
    isError: reportsError,
    refetch: refetchReports,
  } = useQuery({
    queryKey: ['pet-reports', petId],
    queryFn: () => recoveryApi.listReports(petId),
    enabled: Boolean(petId),
  })

  const statusMutation = useMutation({
    mutationFn: ({ reportId, status }: { reportId: string; status: FoundReportStatus }) =>
      recoveryApi.updateReportStatus(petId, reportId, status),
    onSuccess: () => {
      setErrorMsg(null)
      queryClient.invalidateQueries({ queryKey: ['pet-reports', petId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update status.'),
  })

  if (petLoading || scansLoading || reportsLoading) {
    return <LoadingState label="Loading scan history and reports…" />
  }

  if (scansError || reportsError || !pet || !scans || !reports) {
    return (
      <ErrorState
        message="Unable to load recovery activity for this pet."
        onRetry={() => {
          refetchScans()
          refetchReports()
        }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to={`/dashboard/pets/${pet.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E45] hover:text-[#164E41]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {pet.name}
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">
            Recovery Activity — {pet.name}
          </h1>
          <PetStatusBadge status={pet.status} />
        </div>
        <p className="mt-1 text-sm text-[#524E45]">
          QR scans, contact button clicks, and found-pet reports are tracked separately. Clicking
          WhatsApp or Call does not guarantee a message or call was completed.
        </p>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {/* Funnel KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
              QR Scans
            </span>
            <QrCode className="h-4 w-4 text-[#164E41]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[#171717]">
            {scans.total_scans}
          </p>
          <p className="mt-1 text-xs text-[#524E45]">
            Last: {scans.last_scanned_at ? formatDateTime(scans.last_scanned_at) : 'Never'}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
              Call Clicks
            </span>
            <Phone className="h-4 w-4 text-[#164E41]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[#171717]">
            {scans.call_clicks}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
              WhatsApp Clicks
            </span>
            <MessageCircle className="h-4 w-4 text-[#164E41]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[#171717]">
            {scans.whatsapp_clicks}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
              Found Form Opens
            </span>
            <Activity className="h-4 w-4 text-[#FF9900]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-3xl font-extrabold text-[#171717]">
            {scans.found_form_opens}
          </p>
        </Card>
      </div>

      {/* Found-Pet Reports */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[#171717]">
          Found-Pet Reports ({reports.length})
        </h2>

        {reports.length === 0 ? (
          <EmptyState
            title="No found-pet reports yet"
            description="When someone scans a tag and submits a report, it will appear here immediately."
          />
        ) : (
          <div className="space-y-4">
            {reports.map((report) => {
              const hasCoords = report.latitude !== null && report.longitude !== null
              const mapsUrl = hasCoords
                ? `https://www.google.com/maps?q=${report.latitude},${report.longitude}`
                : null
              return (
                <Card key={report.id} className="p-6 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-base font-bold text-[#171717]">
                          {report.finder_name}
                        </h3>
                        <Badge variant={reportBadgeVariant[report.status]}>{report.status}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-[#524E45]">
                        Submitted {formatDateTime(report.created_at)}
                      </p>
                    </div>

                    <select
                      aria-label={`Status for report from ${report.finder_name}`}
                      className="h-9 rounded-lg border border-[#171717/40] bg-white px-2.5 text-xs font-semibold text-[#171717]"
                      value={report.status}
                      disabled={statusMutation.isPending}
                      onChange={(e) =>
                        statusMutation.mutate({
                          reportId: report.id,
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

                  <p className="rounded-xl bg-[#F3EBD8] p-3.5 text-sm text-[#171717]">
                    {report.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <a
                      href={`tel:${report.finder_phone}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#164E41] hover:underline"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      {report.finder_phone}
                    </a>
                    {report.finder_email && (
                      <a
                        href={`mailto:${report.finder_email}`}
                        className="inline-flex items-center gap-1.5 text-[#524E45] hover:text-[#164E41]"
                      >
                        <Mail className="h-4 w-4" aria-hidden="true" />
                        {report.finder_email}
                      </a>
                    )}
                    {report.location_description && (
                      <span className="inline-flex items-center gap-1.5 text-[#524E45]">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                        {report.location_description}
                      </span>
                    )}
                    {mapsUrl && (
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0868C5] hover:underline"
                      >
                        View on Map
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Scan & Contact Events */}
        <Card className="p-6">
          <h2 className="text-base font-bold text-[#171717]">Recent Activity</h2>
          {scans.recent_events.length === 0 ? (
            <p className="mt-3 text-sm text-[#524E45]">No scan or contact events recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#171717/20] text-sm">
              {scans.recent_events.map((ev) => (
                <li key={ev.id} className="flex items-center justify-between py-2.5">
                  <span className="font-medium text-[#171717]">{eventLabel[ev.event_type]}</span>
                  <span className="text-xs text-[#524E45]">{formatDateTime(ev.scanned_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Lost Status History */}
        <Card className="p-6">
          <h2 className="text-base font-bold text-[#171717]">Lost & Recovery History</h2>
          {scans.lost_status_history.length === 0 ? (
            <p className="mt-3 text-sm text-[#524E45]">No lost-mode transitions recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#171717/20] text-sm">
              {scans.lost_status_history.map((h) => (
                <li key={h.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#171717]">
                      {h.previous_status} → {h.new_status}
                    </span>
                    <span className="text-xs text-[#524E45]">{formatDateTime(h.created_at)}</span>
                  </div>
                  {h.note && <p className="text-xs text-[#524E45]">{h.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
