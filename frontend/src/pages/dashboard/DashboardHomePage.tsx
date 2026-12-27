import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  MailWarning,
  PawPrint,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { StickerLabel } from '@/components/common/EditorialGraphics'
import { Alert, Button, Card } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { useAuth } from '@/features/auth/AuthContext'
import { authApi } from '@/features/auth/authApi'
import { petsApi } from '@/features/pets/petsApi'
import { formatSpecies, PetStatusBadge } from '@/features/pets/PetStatusBadge'
import { ApiError } from '@/types/auth'

export function DashboardHomePage() {
  const { user } = useAuth()
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const {
    data: summary,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => petsApi.dashboardSummary(),
  })

  const handleResendVerification = async () => {
    setSending(true)
    setVerifyMsg(null)
    setVerifyError(null)
    try {
      const res = await authApi.resendVerification()
      setVerifyMsg(res.message)
    } catch (err) {
      setVerifyError(err instanceof ApiError ? err.message : 'Unable to send verification email.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-1">
            Owner HQ
          </StickerLabel>
          <h1 className="mt-3 font-editorial text-4xl uppercase leading-none text-[#171717] sm:text-5xl">
            Hey, {user?.full_name.split(' ')[0]}!
          </h1>
          <p className="mt-2 text-sm font-medium text-[#524E45]">
            Keep your pack&apos;s profiles, emergency contacts, and QR tags ready for every adventure.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/products">
            <Button variant="secondary">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Design Tag
            </Button>
          </Link>
          <Link to="/dashboard/pets/new">
            <Button>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Pet
            </Button>
          </Link>
        </div>
      </div>

      {user && !user.email_verified && (
        <Alert
          variant="warning"
          className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <MailWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">Verify your email address</p>
              <p className="text-xs opacity-90">
                Please verify <strong>{user.email}</strong> so recovery alerts reach you reliably.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleResendVerification}
            isLoading={sending}
          >
            Resend link
          </Button>
        </Alert>
      )}
      {verifyMsg && <Alert variant="success">{verifyMsg}</Alert>}
      {verifyError && <Alert variant="error">{verifyError}</Alert>}

      {isLoading && <LoadingState label="Loading dashboard summary…" />}
      {isError && (
        <ErrorState
          message={error instanceof Error ? error.message : 'Unable to load dashboard.'}
          onRetry={() => refetch()}
        />
      )}

      {summary && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl border-2 border-[#171717] bg-[#FFD000] p-5 text-[#171717] shadow-editorial">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Total Pets
                </span>
                <PawPrint className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="mt-3 font-editorial text-5xl leading-none">{summary.total_pets}</p>
              <p className="mt-2 text-xs font-bold opacity-80">
                {summary.active_pets} active
                {summary.archived_pets > 0 ? ` • ${summary.archived_pets} archived` : ''}
              </p>
            </div>

            <div className="rounded-3xl border-2 border-[#171717] bg-[#C91C18] p-5 text-[#F3EBD8] shadow-editorial">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Missing Alerts
                </span>
                <AlertTriangle className="h-5 w-5 text-[#FFD000]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-editorial text-5xl leading-none">{summary.missing_pets}</p>
              <p className="mt-2 text-xs font-bold opacity-85">
                {summary.open_found_reports} open found{' '}
                {summary.open_found_reports === 1 ? 'report' : 'reports'}
              </p>
            </div>

            <div className="rounded-3xl border-2 border-[#171717] bg-[#0868C5] p-5 text-[#F3EBD8] shadow-editorial">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Total QR Scans
                </span>
                <Users className="h-5 w-5 text-[#FFD000]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-editorial text-5xl leading-none">{summary.total_scans}</p>
              <p className="mt-2 text-xs font-bold opacity-85">
                {summary.emergency_contacts_count} emergency{' '}
                {summary.emergency_contacts_count === 1 ? 'contact' : 'contacts'}
              </p>
            </div>

            <div className="rounded-3xl border-2 border-[#171717] bg-[#164E41] p-5 text-[#F3EBD8] shadow-editorial">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Active QR Tags
                </span>
                <QrCode className="h-5 w-5 text-[#FFD000]" aria-hidden="true" />
              </div>
              <p className="mt-3 font-editorial text-5xl leading-none">{summary.active_qr_tags}</p>
              <p className="mt-2 text-xs font-bold opacity-85">Ready for collar scanning</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-3xl uppercase text-[#171717]">Your Pack</h2>
              <Link
                to="/dashboard/pets"
                className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[#0868C5] hover:underline"
              >
                View all
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {summary.recent_pets.length === 0 ? (
              <EmptyState
                title="No pets registered yet"
                description="Add your first dog, cat, or domestic pet to create their permanent digital ID."
                action={
                  <Link to="/dashboard/pets/new">
                    <Button>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Your First Pet
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {summary.recent_pets.map((pet) => (
                  <Link key={pet.id} to={`/dashboard/pets/${pet.id}`} className="group block">
                    <Card className="overflow-hidden shadow-editorial-sm transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-editorial">
                      <div className="relative aspect-[4/3] border-b-2 border-[#171717] bg-[#FFD000]/35">
                        {pet.photo_url ? (
                          <img
                            src={pet.photo_url}
                            alt={pet.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#164E41]/50">
                            <PawPrint className="h-12 w-12" aria-hidden="true" />
                          </div>
                        )}
                        <div className="absolute right-2.5 top-2.5">
                          <PetStatusBadge status={pet.status} />
                        </div>
                      </div>
                      <div className="p-4">
                        <h3 className="truncate font-editorial text-2xl uppercase leading-none text-[#171717]">
                          {pet.name}
                        </h3>
                        <p className="mt-1.5 text-xs font-bold uppercase tracking-wider text-[#524E45]">
                          {formatSpecies(pet.species)}
                          {pet.breed ? ` • ${pet.breed}` : ''}
                        </p>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {(user?.role === 'ADMIN' || user?.role === 'SUPPORT') && (
        <Card className="flex flex-wrap items-center justify-between gap-3 bg-[#FF9900] p-5 shadow-editorial-sm">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[#171717]" aria-hidden="true" />
            <p className="text-sm font-bold text-[#171717]">
              Signed in with <strong>{user.role}</strong> privileges.
            </p>
          </div>
          <Link to="/admin/users">
            <Button variant="outline" size="sm" className="bg-[#FFFDF7]">
              Open Admin Console
            </Button>
          </Link>
        </Card>
      )}
    </div>
  )
}
