import { Badge } from '@/components/ui'
import type { PetSpecies, PetStatus } from '@/types/pet'

const statusMap: Record<
  PetStatus,
  { label: string; variant: 'success' | 'danger' | 'default' | 'neutral' }
> = {
  ACTIVE: { label: 'Active', variant: 'default' },
  MISSING: { label: 'Missing', variant: 'danger' },
  RECOVERED: { label: 'Recovered', variant: 'success' },
  ARCHIVED: { label: 'Archived', variant: 'neutral' },
}

export function PetStatusBadge({ status }: { status: PetStatus }) {
  const cfg = statusMap[status]
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

export function formatSpecies(species: PetSpecies): string {
  if (species === 'DOG') return 'Dog'
  if (species === 'CAT') return 'Cat'
  if (species === 'RABBIT') return 'Rabbit'
  if (species === 'BIRD') return 'Bird'
  return 'Other'
}
