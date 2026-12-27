import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink, KeyRound, PawPrint, QrCode, ShoppingBag } from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { activationApi } from '@/features/activation/activationApi'
import { formatDateTime } from '@/lib/utils'

export function MyTagsPage() {
  const { data: tags, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-tags'],
    queryFn: () => activationApi.listMyTags(),
  })

  if (isLoading) return <LoadingState label="Loading your Pawback tags…" />
  if (isError || !tags) {
    return <ErrorState message="Could not load your Pawback tags." onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-editorial text-3xl uppercase text-[#171717]">My Pawback Tags</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            View active collar tags and activate unclaimed tags purchased for later setup or from
            partner stores.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/activate/start">
            <Button variant="outline" size="sm">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              Activate With Claim Code
            </Button>
          </Link>
          <Link to="/products">
            <Button size="sm">
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              Shop Tags
            </Button>
          </Link>
        </div>
      </div>

      {tags.length === 0 ? (
        <EmptyState
          title="No Pawback tags yet"
          description="Buy a personalised tag or activate a sealed tag you picked up from a retail partner."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/activate/start">
                <Button variant="outline">Activate a Tag</Button>
              </Link>
              <Link to="/products">
                <Button>Explore Tag Designs</Button>
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {tags.map((tag) => (
            <Card key={tag.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <QrCode className="h-4 w-4 text-[#164E41]" aria-hidden="true" />
                      <h2 className="font-display text-lg font-extrabold text-[#171717]">
                        {tag.pet_name || tag.label || 'Unclaimed Tag'}
                      </h2>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-[#524E45]">
                      Serial: {tag.serial_number} • Token: {tag.masked_token}
                    </p>
                  </div>
                  <Badge
                    variant={
                      tag.status === 'ACTIVE'
                        ? 'success'
                        : tag.status === 'UNCLAIMED'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {tag.status}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <Badge variant="neutral">Channel: {tag.sales_channel}</Badge>
                  <Badge variant="neutral">Inventory: {tag.inventory_status}</Badge>
                  {tag.design_name && <Badge variant="default">{tag.design_name}</Badge>}
                  {tag.batch_code && <Badge variant="neutral">Batch {tag.batch_code}</Badge>}
                </div>

                <p className="text-xs text-[#524E45]">
                  {tag.needs_activation
                    ? 'Ready to activate. Enter the concealed claim code from inside your package.'
                    : tag.activated_at
                      ? `Activated ${formatDateTime(tag.activated_at)}`
                      : `Created ${formatDateTime(tag.created_at)}`}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#171717]/10">
                {tag.needs_activation ? (
                  <Link to={`/activate/${tag.public_token}`} className="flex-1">
                    <Button size="sm" className="w-full">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      Activate Now
                    </Button>
                  </Link>
                ) : (
                  tag.pet_id && (
                    <Link to={`/dashboard/pets/${tag.pet_id}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        <PawPrint className="h-4 w-4" aria-hidden="true" />
                        View Pet
                      </Button>
                    </Link>
                  )
                )}
                <Link to={`/p/${tag.public_token}`}>
                  <Button variant="ghost" size="sm">
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    Public Page
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
