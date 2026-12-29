import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRightLeft, History, ShieldCheck, UserMinus, UserPlus } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { healthApi } from '@/features/health/healthApi'
import { petsApi } from '@/features/pets/petsApi'
import { formatDateTime } from '@/lib/utils'
import { ApiError } from '@/types/auth'

export function PetIdentityPage() {
  const { petId = '' } = useParams<{ petId: string }>()
  const qc = useQueryClient()

  const [cgEmail, setCgEmail] = useState('')
  const [cgLabel, setCgLabel] = useState('Family Member')
  const [cgEditProfile, setCgEditProfile] = useState(false)
  const [cgViewHealth, setCgViewHealth] = useState(false)
  const [cgEditHealth, setCgEditHealth] = useState(false)
  const [cgReminders, setCgReminders] = useState(true)

  const [xferEmail, setXferEmail] = useState('')
  const [xferIncludeHealth, setXferIncludeHealth] = useState(false)
  const [xferRevokeCgs, setXferRevokeCgs] = useState(true)
  const [xferNote, setXferNote] = useState('')

  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: pet, isLoading, isError, refetch } = useQuery({
    queryKey: ['pet', petId],
    queryFn: () => petsApi.get(petId),
    enabled: Boolean(petId),
  })

  const { data: caregivers } = useQuery({
    queryKey: ['pet-caregivers', petId],
    queryFn: () => healthApi.listCaregivers(petId),
    enabled: Boolean(petId),
  })

  const { data: history } = useQuery({
    queryKey: ['pet-identity-history', petId],
    queryFn: () => healthApi.listIdentityHistory(petId),
    enabled: Boolean(petId),
  })

  const addCgMutation = useMutation({
    mutationFn: () =>
      healthApi.addCaregiver(petId, {
        user_email: cgEmail.trim(),
        relationship_label: cgLabel.trim() || 'Caregiver',
        can_view_profile: true,
        can_edit_profile: cgEditProfile,
        can_view_health: cgViewHealth,
        can_edit_health: cgEditHealth,
        can_receive_reminders: cgReminders,
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback('Caregiver added with explicit permissions.')
      setCgEmail('')
      qc.invalidateQueries({ queryKey: ['pet-caregivers', petId] })
      qc.invalidateQueries({ queryKey: ['pet-identity-history', petId] })
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to add caregiver.'),
  })

  const revokeCgMutation = useMutation({
    mutationFn: (cgId: string) => healthApi.revokeCaregiver(petId, cgId),
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback('Caregiver access revoked immediately.')
      qc.invalidateQueries({ queryKey: ['pet-caregivers', petId] })
      qc.invalidateQueries({ queryKey: ['pet-identity-history', petId] })
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to revoke caregiver.'),
  })

  const xferMutation = useMutation({
    mutationFn: () =>
      healthApi.initiateTransfer(petId, {
        to_email: xferEmail.trim(),
        include_health_history: xferIncludeHealth,
        revoke_existing_caregivers: xferRevokeCgs,
        transfer_note: xferNote.trim() || undefined,
      }),
    onSuccess: () => {
      setErrorMsg(null)
      setFeedback('Ownership transfer initiated. The recipient must accept it from their account.')
      setXferEmail('')
      setXferNote('')
      qc.invalidateQueries({ queryKey: ['pet-identity-history', petId] })
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to initiate ownership transfer.'),
  })

  if (isLoading) return <LoadingState label="Loading permanent Pet ID…" />
  if (isError || !pet) {
    return <ErrorState message="Could not load pet identity." onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-6">
      <Link
        to={`/dashboard/pets/${pet.id}`}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#164E41] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to {pet.name}
      </Link>

      <Card className="p-6 bg-[#FFD000]/25 border-2 border-[#171717]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#164E41]">
              Permanent Pawback Pet ID
            </p>
            <h1 className="mt-1 font-mono text-2xl font-extrabold text-[#171717] sm:text-3xl">
              {pet.pet_code || 'Assigned automatically'}
            </h1>
            <p className="mt-1 text-xs text-[#524E45]">
              Stays unchanged for {pet.name}&apos;s lifetime — even if QR tags are replaced or
              ownership transfers. Never exposed on public QR scans.
            </p>
          </div>
          <Badge variant="success">
            <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
            Immutable ID
          </Badge>
        </div>
      </Card>

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {/* Caregivers */}
      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-[#164E41]" aria-hidden="true" />
          <h2 className="font-display text-xl font-extrabold uppercase text-[#171717]">
            Authorised Caregivers
          </h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (cgEmail.trim()) addCgMutation.mutate()
          }}
          className="space-y-3 rounded-2xl border border-[#171717]/20 bg-[#F3EBD8] p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="cg-email">Caregiver Account Email *</Label>
              <Input
                id="cg-email"
                type="email"
                required
                placeholder="family@example.com"
                value={cgEmail}
                onChange={(e) => setCgEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cg-label">Relationship Label</Label>
              <Input
                id="cg-label"
                placeholder="e.g. Dog Walker, Spouse"
                value={cgLabel}
                onChange={(e) => setCgLabel(e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-[#171717]">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked disabled /> View profile (always on)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cgEditProfile}
                onChange={(e) => setCgEditProfile(e.target.checked)}
              />{' '}
              Edit profile
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cgViewHealth}
                onChange={(e) => setCgViewHealth(e.target.checked)}
              />{' '}
              View health records
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cgEditHealth}
                onChange={(e) => setCgEditHealth(e.target.checked)}
              />{' '}
              Add/edit health records
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cgReminders}
                onChange={(e) => setCgReminders(e.target.checked)}
              />{' '}
              Receive reminders
            </label>
          </div>
          <Button type="submit" size="sm" isLoading={addCgMutation.isPending}>
            Grant Access
          </Button>
        </form>

        <div className="space-y-2.5">
          {(caregivers ?? []).length === 0 ? (
            <p className="text-xs text-[#524E45]">No caregivers added yet.</p>
          ) : (
            (caregivers ?? []).map((cg) => (
              <div
                key={cg.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#171717]/15 bg-white p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-[#171717]">
                    {cg.user_name}{' '}
                    <span className="font-normal text-[#524E45]">({cg.relationship_label})</span>
                  </p>
                  <p className="text-[#524E45]">{cg.user_email}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <Badge variant={cg.status === 'ACTIVE' ? 'success' : 'neutral'}>
                      {cg.status}
                    </Badge>
                    {cg.can_edit_profile && <Badge variant="neutral">Edit Profile</Badge>}
                    {cg.can_view_health && <Badge variant="default">View Health</Badge>}
                    {cg.can_edit_health && <Badge variant="warning">Edit Health</Badge>}
                  </div>
                </div>
                {cg.status === 'ACTIVE' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-[#C91C18] hover:bg-[#FCE5E4]"
                    onClick={() => revokeCgMutation.mutate(cg.id)}
                  >
                    <UserMinus className="h-4 w-4" aria-hidden="true" />
                    Revoke
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Ownership Transfer */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-5 w-5 text-[#0868C5]" aria-hidden="true" />
          <h2 className="font-display text-xl font-extrabold uppercase text-[#171717]">
            Transfer Ownership
          </h2>
        </div>
        <p className="text-xs text-[#524E45]">
          {pet.name}&apos;s permanent Pet ID stays unchanged. Private medical history is{' '}
          <strong>kept hidden</strong> unless you explicitly opt in below.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (xferEmail.trim()) xferMutation.mutate()
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="xfer-email">New Owner Email *</Label>
              <Input
                id="xfer-email"
                type="email"
                required
                placeholder="new-owner@example.com"
                value={xferEmail}
                onChange={(e) => setXferEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="xfer-note">Transfer Note (optional)</Label>
              <Input
                id="xfer-note"
                value={xferNote}
                onChange={(e) => setXferNote(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2 text-xs font-medium">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={xferIncludeHealth}
                onChange={(e) => setXferIncludeHealth(e.target.checked)}
              />
              Explicitly include prior private healthcare history for the new owner
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={xferRevokeCgs}
                onChange={(e) => setXferRevokeCgs(e.target.checked)}
              />
              Revoke all existing caregivers when transfer is accepted
            </label>
          </div>
          <Button type="submit" variant="outline" size="sm" isLoading={xferMutation.isPending}>
            Initiate Transfer
          </Button>
        </form>
      </Card>

      {/* Audit History */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-[#164E41]" aria-hidden="true" />
          <h2 className="font-display text-xl font-extrabold uppercase text-[#171717]">
            Identity &amp; Ownership History
          </h2>
        </div>
        <ul className="divide-y divide-[#171717]/10 text-xs">
          {(history ?? []).map((ev) => (
            <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <span className="font-extrabold text-[#171717]">
                  {ev.event_type.replaceAll('_', ' ')}
                </span>{' '}
                <span className="font-mono text-[#164E41]">({ev.pet_code_snapshot})</span>
                {ev.actor_name && (
                  <span className="text-[#524E45]"> • by {ev.actor_name}</span>
                )}
              </div>
              <span className="text-[#524E45]">{formatDateTime(ev.created_at)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
