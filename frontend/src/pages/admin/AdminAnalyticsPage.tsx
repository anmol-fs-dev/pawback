import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Card } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import type { DailyMetricPoint } from '@/types/admin'

function MiniBarSeries({ title, points, color }: { title: string; points: DailyMetricPoint[]; color: string }) {
  const maxVal = Math.max(1, ...points.map((p) => p.count))
  const total = points.reduce((sum, p) => sum + p.count, 0)
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#171717]">{title}</h3>
        <span className="text-xs font-semibold text-[#524E45]">Total: {total}</span>
      </div>
      <div className="mt-4 flex h-28 items-end gap-1.5" aria-label={title}>
        {points.map((pt) => {
          const pct = Math.max(pt.count > 0 ? 12 : 4, Math.round((pt.count / maxVal) * 100))
          return (
            <div key={pt.date} className="flex flex-1 flex-col items-center gap-1" title={`${pt.date}: ${pt.count}`}>
              <div
                className="w-full rounded-t-md transition-all"
                style={{ height: `${pct}%`, backgroundColor: pt.count > 0 ? color : '#171717/20' }}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-[#524E45]">
        <span>{points[0]?.date.slice(5)}</span>
        <span>{points[points.length - 1]?.date.slice(5)}</span>
      </div>
    </Card>
  )
}

export function AdminAnalyticsPage() {
  const [windowDays, setWindowDays] = useState(14)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-analytics', windowDays],
    queryFn: () => adminApi.analytics(windowDays),
  })

  if (isLoading) return <LoadingState label="Calculating analytics…" />
  if (isError || !data) {
    return <ErrorState message="Could not load analytics." onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Analytics</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Real PostgreSQL trends for registrations, scans, contact clicks, and recovery outcomes.
          </p>
        </div>
        <select
          className="h-10 rounded-xl border border-[#171717/40] bg-white px-3 text-sm"
          value={windowDays}
          onChange={(e) => setWindowDays(Number(e.target.value))}
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>

      <Alert variant="info">{data.data_note}</Alert>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">QR Scans</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#171717]">{data.total_scans}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
            Contact Click Rate
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#164E41]">
            {data.contact_click_rate_percent !== null ? `${data.contact_click_rate_percent}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-[#524E45]">
            {data.call_clicks} call • {data.whatsapp_clicks} WhatsApp clicks
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
            Found Reports
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#171717]">
            {data.total_found_reports}
          </p>
          <p className="mt-1 text-xs text-[#524E45]">{data.found_form_opens} form opens</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
            Recovery Rate
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#164E41]">
            {data.recovery_rate_percent !== null ? `${data.recovery_rate_percent}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-[#524E45]">
            {data.recovered_cases} / {data.missing_or_recovered_cases} missing cases
          </p>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <MiniBarSeries title="User Registrations" points={data.registrations_by_day} color="#164E41" />
        <MiniBarSeries title="QR Tag Scans" points={data.scans_by_day} color="#0868C5" />
        <MiniBarSeries title="Found-Pet Reports" points={data.found_reports_by_day} color="#FF9900" />
      </div>
    </div>
  )
}
