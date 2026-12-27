import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Alert, Button, Card, Input } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { useAuth } from '@/features/auth/AuthContext'
import { formatSpecies, PetStatusBadge } from '@/features/pets/PetStatusBadge'
import { formatDate } from '@/lib/utils'
import { ApiError } from '@/types/auth'
import type { PetStatus } from '@/types/pet'

export function AdminPetsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<PetStatus | ''>('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const isAdmin = user?.role === 'ADMIN'

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-pets', { search, status }],
    queryFn: () =>
      adminApi.listPets({ search: search || undefined, status: status || undefined, page_size: 30 }),
  })

  const archiveMutation = useMutation({
    mutationFn: (petId: string) => adminApi.archivePet(petId, 'Archived by administrator'),
    onSuccess: () => {
      setErrorMsg(null)
      qc.invalidateQueries({ queryKey: ['admin-pets'] })
      qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to archive pet.'),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Pets</h1>
          <p className="mt-1 text-sm text-[#524E45]">Review registered pet profiles across owners.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#524E45]"
              aria-hidden="true"
            />
            <Input
              placeholder="Search pet or owner email…"
              className="pl-9 w-60"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="h-11 rounded-xl border border-[#171717/40] bg-white px-3 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value as PetStatus | '')}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="MISSING">Missing</option>
            <option value="RECOVERED">Recovered</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}
      {isLoading && <LoadingState label="Loading pets…" />}
      {isError && <ErrorState message="Could not load pets." onRetry={() => refetch()} />}
      {data && data.items.length === 0 && (
        <EmptyState title="No pets found" description="Try adjusting your search or filter." />
      )}

      {data && data.items.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#171717/20] bg-[#F3EBD8] text-xs font-semibold uppercase tracking-wider text-[#524E45]">
                <tr>
                  <th className="px-5 py-3.5">Pet</th>
                  <th className="px-5 py-3.5">Owner</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Active QR</th>
                  <th className="px-5 py-3.5">Created</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717/20]">
                {data.items.map((pet) => (
                  <tr key={pet.id} className="hover:bg-[#F3EBD8]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#171717]">{pet.name}</p>
                      <p className="text-xs text-[#524E45]">
                        {formatSpecies(pet.species)}
                        {pet.breed ? ` • ${pet.breed}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-[#171717]">{pet.owner_name}</p>
                      <p className="text-xs text-[#524E45]">{pet.owner_email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <PetStatusBadge status={pet.status} />
                    </td>
                    <td className="px-5 py-3.5 text-[#524E45]">{pet.active_qr_count}</td>
                    <td className="px-5 py-3.5 text-[#524E45] whitespace-nowrap">
                      {formatDate(pet.created_at)}
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        {pet.status !== 'ARCHIVED' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={archiveMutation.isPending}
                            onClick={() => archiveMutation.mutate(pet.id)}
                          >
                            Archive
                          </Button>
                        ) : (
                          <span className="text-xs text-[#524E45]">Archived</span>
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
