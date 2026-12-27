import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, PawPrint, Plus, Search, Users } from 'lucide-react'
import { StickerLabel } from '@/components/common/EditorialGraphics'
import { Button, Card, Input } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { petsApi } from '@/features/pets/petsApi'
import { formatSpecies, PetStatusBadge } from '@/features/pets/PetStatusBadge'
import type { PetSpecies, PetStatus } from '@/types/pet'

export function MyPetsPage() {
  const [search, setSearch] = useState('')
  const [species, setSpecies] = useState<PetSpecies | ''>('')
  const [status, setStatus] = useState<PetStatus | ''>('')
  const [includeArchived, setIncludeArchived] = useState(false)

  const { data: pets, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['pets', { search, species, status, includeArchived }],
    queryFn: () =>
      petsApi.list({
        search: search.trim() || undefined,
        species: species || undefined,
        status: status || undefined,
        include_archived: includeArchived,
      }),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]" rotate="-rotate-1">
            Your Pack
          </StickerLabel>
          <h1 className="mt-3 font-editorial text-4xl uppercase leading-none text-[#171717] sm:text-5xl">
            My Pets
          </h1>
          <p className="mt-2 text-sm font-medium text-[#524E45]">
            Manage digital profiles, photos, medical warnings, and emergency contacts.
          </p>
        </div>
        <Link to="/dashboard/pets/new">
          <Button>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Pet
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <Card className="bg-[#FFFDF7] p-4 shadow-editorial-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#524E45]"
              aria-hidden="true"
            />
            <Input
              type="search"
              placeholder="Search by name or breed…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="Filter by species"
            className="h-11 rounded-full border-2 border-[#171717] bg-[#F3EBD8] px-4 text-xs font-extrabold uppercase tracking-wider text-[#171717]"
            value={species}
            onChange={(e) => setSpecies(e.target.value as PetSpecies | '')}
          >
            <option value="">All species</option>
            <option value="DOG">Dogs</option>
            <option value="CAT">Cats</option>
            <option value="OTHER">Other</option>
          </select>
          <select
            aria-label="Filter by status"
            className="h-11 rounded-full border-2 border-[#171717] bg-[#F3EBD8] px-4 text-xs font-extrabold uppercase tracking-wider text-[#171717]"
            value={status}
            onChange={(e) => setStatus(e.target.value as PetStatus | '')}
          >
            <option value="">Active statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="MISSING">Missing</option>
            <option value="RECOVERED">Recovered</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-bold uppercase tracking-wider text-[#171717]">
            <input
              type="checkbox"
              className="h-4 w-4 rounded accent-[#164E41]"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            Archived
          </label>
        </div>
      </Card>

      {isLoading && <LoadingState label="Loading your pets…" />}
      {isError && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load pets.'}
          onRetry={() => refetch()}
        />
      )}

      {pets && pets.length === 0 && (
        <EmptyState
          title="No pets found"
          description={
            search || species || status
              ? 'No pet profiles match your current filters.'
              : 'Register your first dog, cat, or pet to create their permanent digital ID.'
          }
          action={
            !search && !species && !status ? (
              <Link to="/dashboard/pets/new">
                <Button>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Register Your First Pet
                </Button>
              </Link>
            ) : undefined
          }
        />
      )}

      {pets && pets.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {pets.map((pet, idx) => {
            const bgColors = ['bg-[#FFD000]/30', 'bg-[#0868C5]/15', 'bg-[#FF9900]/25']
            return (
              <Link key={pet.id} to={`/dashboard/pets/${pet.id}`} className="group block">
                <Card className="flex h-full flex-col overflow-hidden shadow-editorial transition-all duration-200 group-hover:-translate-y-1.5">
                  <div
                    className={`relative aspect-[4/3] w-full overflow-hidden border-b-2 border-[#171717] ${
                      bgColors[idx % bgColors.length]
                    }`}
                  >
                    {pet.photo_url ? (
                      <img
                        src={pet.photo_url}
                        alt={pet.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#164E41]/50">
                        <PawPrint className="h-14 w-14" aria-hidden="true" />
                      </div>
                    )}
                    <div className="absolute right-3 top-3">
                      <PetStatusBadge status={pet.status} />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <h2 className="font-editorial text-3xl uppercase leading-none text-[#171717] group-hover:text-[#164E41]">
                      {pet.name}
                    </h2>
                    <p className="mt-1.5 text-xs font-bold uppercase tracking-wider text-[#524E45]">
                      {formatSpecies(pet.species)}
                      {pet.breed ? ` • ${pet.breed}` : ''}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t-2 border-[#171717]/15 pt-3 text-xs font-bold text-[#524E45]">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-[#171717]" aria-hidden="true" />
                        {pet.emergency_contact_count}{' '}
                        {pet.emergency_contact_count === 1 ? 'contact' : 'contacts'}
                        {' • '}
                        {pet.active_qr_count} QR
                      </span>
                      <span className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wider text-[#164E41]">
                        Manage
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
