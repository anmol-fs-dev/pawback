import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AlertTriangle,
  Flag,
  Package,
  PawPrint,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDateTime } from '@/lib/utils'

export function AdminOverviewPage() {
  const { user } = useAuth()
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => adminApi.dashboard(),
  })

  if (isLoading) return <LoadingState label="Loading platform overview…" />
  if (isError || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Could not load admin dashboard.'}
        onRetry={() => refetch()}
      />
    )
  }

  const cards = [
    { label: 'Total Users', value: data.total_users, sub: `${data.active_users} active`, icon: Users, to: '/admin/users' },
    { label: 'Registered Pets', value: data.total_pets, sub: `${data.active_pets} active • ${data.archived_pets} archived`, icon: PawPrint, to: '/admin/pets' },
    { label: 'Missing Pets', value: data.missing_pets, sub: `${data.recovered_pets} recovered`, icon: AlertTriangle, to: '/admin/pets' },
    { label: 'Active QR Tags', value: data.active_qr_tags, sub: `${data.inactive_or_revoked_qr_tags} inactive/revoked`, icon: QrCode, to: '/admin/qr-tags' },
    { label: 'Total QR Scans', value: data.total_scans, sub: `${data.total_contact_clicks} call/WA clicks`, icon: Activity, to: '/admin/analytics' },
    { label: 'Found Reports', value: data.total_found_reports, sub: `${data.open_found_reports} open`, icon: Flag, to: '/admin/reports' },
    { label: 'Active Products', value: data.active_products, sub: 'Payments deferred', icon: Package, to: '/admin/products' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717] sm:text-3xl">Admin Overview</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Live platform metrics from Supabase PostgreSQL. Signed in as{' '}
            <strong>{user?.role}</strong>.
          </p>
        </div>
        <Link to="/admin/analytics">
          <Button variant="outline" size="sm">
            View Analytics
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, sub, icon: Icon, to }) => (
          <Link key={label} to={to} className="group block">
            <Card className="p-5 transition-colors group-hover:border-[#0868C5]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
                  {label}
                </span>
                <Icon className="h-4 w-4 text-[#164E41]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-display text-3xl font-extrabold text-[#171717]">{value}</p>
              <p className="mt-1 text-xs text-[#524E45]">{sub}</p>
            </Card>
          </Link>
        ))}

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#524E45]">
              Payments
            </span>
            <ShieldCheck className="h-4 w-4 text-[#FF9900]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-display text-xl font-extrabold text-[#171717]">Deferred</p>
          <p className="mt-1 text-xs text-[#524E45]">Razorpay orders queued for later milestone</p>
        </Card>
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#171717]">Recent Audit Activity</h2>
          {user?.role === 'ADMIN' && (
            <Link to="/admin/audit-logs" className="text-xs font-semibold text-[#164E41] hover:underline">
              View all →
            </Link>
          )}
        </div>
        {data.recent_audit_logs.length === 0 ? (
          <p className="mt-3 text-sm text-[#524E45]">No administrative actions recorded yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[#171717/20] text-sm">
            {data.recent_audit_logs.map((log) => (
              <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="flex items-center gap-2">
                  <Badge variant="default">{log.action}</Badge>
                  <span className="text-xs text-[#524E45]">
                    {log.entity_type} {log.entity_id ? `• ${log.entity_id.slice(0, 8)}…` : ''}
                  </span>
                </div>
                <span className="text-xs text-[#524E45]">{formatDateTime(log.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
