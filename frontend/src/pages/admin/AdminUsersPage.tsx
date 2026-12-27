import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Alert, Badge, Button, Card, Input } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminUsersApi } from '@/features/auth/authApi'
import { useAuth } from '@/features/auth/AuthContext'
import { formatDate } from '@/lib/utils'
import { ApiError } from '@/types/auth'

export function AdminUsersPage() {
  const { user: currentUser } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState<string | null>(null)

  const isAdmin = currentUser?.role === 'ADMIN'

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-users', { search, page }],
    queryFn: () => adminUsersApi.list({ search: search || undefined, page, page_size: 15 }),
  })

  const statusMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      adminUsersApi.updateStatus(userId, { is_active: isActive }),
    onSuccess: () => {
      setActionError(null)
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      queryClient.invalidateQueries({ queryKey: ['admin-users-summary'] })
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update user status.')
    },
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Users</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Search registered accounts and review verification or status details.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#524E45]"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search name, email, phone…"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
      </div>

      {actionError && <Alert variant="error">{actionError}</Alert>}

      {isLoading && <LoadingState label="Loading users…" />}
      {isError && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Could not fetch users.'}
          onRetry={() => refetch()}
        />
      )}

      {data && data.items.length === 0 && (
        <EmptyState
          title="No matching users"
          description="Try adjusting your search query."
        />
      )}

      {data && data.items.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#171717/20] bg-[#F3EBD8] text-xs font-semibold uppercase tracking-wider text-[#524E45]">
                <tr>
                  <th className="px-5 py-3.5">User</th>
                  <th className="px-5 py-3.5">Phone</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Joined</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717/20]">
                {data.items.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F3EBD8]/60">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#171717]">{row.full_name}</p>
                      <p className="text-xs text-[#524E45]">{row.email}</p>
                    </td>
                    <td className="px-5 py-4 text-[#524E45] whitespace-nowrap">{row.phone}</td>
                    <td className="px-5 py-4">
                      <Badge variant={row.role === 'ADMIN' ? 'default' : 'neutral'}>
                        {row.role}
                      </Badge>
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={row.is_active ? 'success' : 'danger'}>
                        {row.is_active ? 'Active' : 'Suspended'}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-[#524E45] whitespace-nowrap">
                      {formatDate(row.created_at)}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-4 text-right">
                        {row.id !== currentUser?.id ? (
                          <Button
                            variant="outline"
                            size="sm"
                            isLoading={
                              statusMutation.isPending &&
                              statusMutation.variables?.userId === row.id
                            }
                            onClick={() =>
                              statusMutation.mutate({
                                userId: row.id,
                                isActive: !row.is_active,
                              })
                            }
                          >
                            {row.is_active ? 'Suspend' : 'Reactivate'}
                          </Button>
                        ) : (
                          <span className="text-xs text-[#524E45]">You</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.total_pages > 1 && (
            <div className="flex items-center justify-between border-t border-[#171717/20] px-5 py-3 text-sm">
              <span className="text-[#524E45]">
                Page {data.page} of {data.total_pages} ({data.total} total)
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
