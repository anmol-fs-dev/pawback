import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Badge, Button, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { formatDateTime } from '@/lib/utils'

export function AdminAuditLogsPage() {
  const [page, setPage] = useState(1)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-audit-logs', page],
    queryFn: () => adminApi.listAuditLogs(page),
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#171717]">Audit Logs</h1>
        <p className="mt-1 text-sm text-[#524E45]">
          Immutable record of administrative moderation, revocation, and catalogue updates.
        </p>
      </div>

      {isLoading && <LoadingState label="Loading audit logs…" />}
      {isError && <ErrorState message="Could not load audit logs." onRetry={() => refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState title="No audit logs yet" description="Admin actions will appear here." />
      )}

      {data && data.items.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#171717/20] bg-[#F3EBD8] text-xs font-semibold uppercase tracking-wider text-[#524E45]">
                <tr>
                  <th className="px-5 py-3.5">Action</th>
                  <th className="px-5 py-3.5">Entity</th>
                  <th className="px-5 py-3.5">Details</th>
                  <th className="px-5 py-3.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717/20]">
                {data.items.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F3EBD8]/60">
                    <td className="px-5 py-3.5">
                      <Badge variant="default">{log.action}</Badge>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#524E45]">
                      {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}…)` : ''}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-[11px] text-[#524E45] max-w-xs truncate">
                      {JSON.stringify(log.details)}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#524E45] whitespace-nowrap">
                      {formatDateTime(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-[#171717/20] px-5 py-3 text-xs">
              <span>
                Page {data.page} of {data.total_pages}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Prev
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
