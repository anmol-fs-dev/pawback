import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Flag,
  HeartPulse,
  MessageCircle,
  PawPrint,
  Phone,
  ShieldAlert,
} from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { Badge, Button, Card } from '@/components/ui'
import { formatSpecies } from '@/features/pets/PetStatusBadge'
import { qrApi } from '@/features/qr/qrApi'
import { recoveryApi } from '@/features/recovery/recoveryApi'

export function PublicPetPage() {
  const { token = '' } = useParams<{ token: string }>()
  const scanLoggedRef = useRef<string | null>(null)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-pet', token],
    queryFn: () => qrApi.lookupPublic(token),
    enabled: Boolean(token),
    retry: 1,
  })

  // Fire ONE deduplicated scan event when an active profile loads cleanly.
  useEffect(() => {
    if (data?.state === 'OK' && token && scanLoggedRef.current !== token) {
      scanLoggedRef.current = token
      void recoveryApi.recordScan(token)
    }
  }, [data?.state, token])

  return (
    <div className="min-h-screen bg-[#F3EBD8] text-[#171717]">
      <header className="border-b border-[#171717/20] bg-white px-4 py-3">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <span className="text-[11px] font-medium text-[#524E45]">Pet ID Card</span>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-6 sm:py-8">
        {isLoading && <LoadingState label="Loading pet ID…" />}
        {isError && (
          <ErrorState
            title="Could not load pet profile"
            message="Please check your internet connection and scan the tag again."
            onRetry={() => refetch()}
          />
        )}

        {data && data.state === 'UNCLAIMED_TAG' && (
          <Card className="p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#FFD000] text-[#171717] shadow-[3px_3px_0_0_#171717]">
              <PawPrint className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-editorial text-3xl uppercase text-[#171717]">
                Your Pawback tag is ready.
              </h1>
              <p className="mt-2 text-sm text-[#524E45]">
                This physical tag hasn&apos;t been linked to a pet yet. Use the concealed one-time
                claim code from inside your sealed package to activate it in under a minute.
              </p>
              {data.serial_number && (
                <p className="mt-3 inline-block rounded-full border border-[#171717]/30 bg-[#F3EBD8] px-3.5 py-1 font-mono text-xs font-bold text-[#164E41]">
                  Tag Serial: {data.serial_number}
                </p>
              )}
            </div>
            <Link to={`/activate/${token}`} className="block pt-1">
              <Button size="lg" className="w-full">
                Activate My Tag
              </Button>
            </Link>
            <p className="text-xs text-[#524E45]">
              Do not purchase or activate a retail tag if its tamper-evident seal was already
              broken.
            </p>
          </Card>
        )}

        {data && data.state !== 'OK' && data.state !== 'UNCLAIMED_TAG' && (
          <Card className="p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF0CC] text-[#FF9900]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-extrabold text-[#171717]">
              {data.state === 'INACTIVE_TAG'
                ? 'QR Tag Inactive'
                : data.state === 'ARCHIVED_PET'
                  ? 'Profile Unavailable'
                  : 'Tag Not Recognized'}
            </h1>
            <p className="mt-2 text-sm text-[#524E45]">{data.message}</p>
            <p className="mt-4 text-xs text-[#524E45]">
              No app or account is required to use Pawback tags.
            </p>
          </Card>
        )}

        {data && data.state === 'OK' && data.pet && (
          <div className="space-y-4">
            {data.pet.status === 'MISSING' && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-2xl border border-[#C91C18] bg-[#C91C18] p-4 text-white shadow-sm"
              >
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="font-display text-lg font-extrabold uppercase tracking-wide">
                    Missing Pet — Please Help
                  </h2>
                  <p className="mt-0.5 text-sm text-white/95">
                    {data.pet.missing_pet_instructions ||
                      'This pet has been reported missing by their family. Please contact the owner right away if it is safe to do so.'}
                  </p>
                </div>
              </div>
            )}

            <Card className="overflow-hidden">
              <div className="aspect-[4/3] w-full bg-[#FFD000/35]">
                {data.pet.photo_url ? (
                  <img
                    src={data.pet.photo_url}
                    alt={data.pet.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#164E41]/35">
                    <PawPrint className="h-16 w-16" aria-hidden="true" />
                  </div>
                )}
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h1 className="text-3xl font-extrabold text-[#171717]">{data.pet.name}</h1>
                  <Badge
                    variant={
                      data.pet.status === 'MISSING'
                        ? 'danger'
                        : data.pet.status === 'RECOVERED'
                          ? 'success'
                          : 'default'
                    }
                  >
                    {data.pet.status === 'MISSING' ? 'MISSING' : formatSpecies(data.pet.species)}
                  </Badge>
                </div>

                <p className="mt-1 text-sm text-[#524E45]">
                  {[
                    formatSpecies(data.pet.species),
                    data.pet.breed,
                    data.pet.gender
                      ? data.pet.gender.charAt(0) + data.pet.gender.slice(1).toLowerCase()
                      : null,
                    data.pet.approximate_age,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>

                {/* Primary Contact Buttons (only shown if owner opted in) */}
                {(data.pet.show_call_button || data.pet.show_whatsapp_button) && (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {data.pet.show_call_button && data.pet.owner_phone && (
                      <a
                        href={`tel:${data.pet.owner_phone}`}
                        onClick={() => void recoveryApi.recordContactEvent(token, 'CALL_CLICK')}
                        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#164E41] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#123D30]"
                      >
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        CALL OWNER
                      </a>
                    )}
                    {data.pet.show_whatsapp_button && data.pet.whatsapp_url && (
                      <a
                        href={data.pet.whatsapp_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void recoveryApi.recordContactEvent(token, 'WHATSAPP_CLICK')}
                        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#164E41] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#1F6E49]"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        WHATSAPP OWNER
                      </a>
                    )}
                  </div>
                )}

                {/* Always-available privacy-preserving Found Report action */}
                <Link
                  to={`/p/${token}/found`}
                  onClick={() => void recoveryApi.recordContactEvent(token, 'FOUND_FORM_OPEN')}
                  className="mt-3 block"
                >
                  <Button
                    variant={data.pet.status === 'MISSING' ? 'danger' : 'outline'}
                    size="lg"
                    className="w-full"
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                    I Have Found This Pet
                  </Button>
                </Link>

                {!data.pet.show_call_button && !data.pet.show_whatsapp_button && (
                  <p className="mt-3 text-center text-xs text-[#524E45]">
                    Direct phone contact is hidden for owner privacy. Use the button above to send
                    a safe found-pet report without creating an account.
                  </p>
                )}
              </div>
            </Card>

            {(data.pet.public_medical_notes || data.pet.public_handling_instructions) && (
              <Card className="p-5 space-y-3">
                {data.pet.public_medical_notes && (
                  <div className="flex items-start gap-2.5">
                    <HeartPulse
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#C91C18]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#C91C18]">
                        Medical Warning
                      </p>
                      <p className="mt-0.5 text-sm text-[#171717]">
                        {data.pet.public_medical_notes}
                      </p>
                    </div>
                  </div>
                )}
                {data.pet.public_handling_instructions && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#164E41]">
                      Handling Instructions
                    </p>
                    <p className="mt-0.5 text-sm text-[#171717]">
                      {data.pet.public_handling_instructions}
                    </p>
                  </div>
                )}
              </Card>
            )}

            {(data.pet.colour || data.pet.identifying_marks) && (
              <Card className="p-5 space-y-1.5 text-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-[#524E45]">
                  Identifying Characteristics
                </p>
                {data.pet.colour && (
                  <p>
                    <span className="font-medium text-[#524E45]">Colour: </span>
                    {data.pet.colour}
                  </p>
                )}
                {data.pet.identifying_marks && (
                  <p>
                    <span className="font-medium text-[#524E45]">Marks: </span>
                    {data.pet.identifying_marks}
                  </p>
                )}
              </Card>
            )}

            {data.pet.public_contacts.length > 0 && (
              <Card className="p-5 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#524E45]">
                  Backup Contacts
                </p>
                {data.pet.public_contacts.map((c) => (
                  <a
                    key={`${c.contact_name}-${c.phone}`}
                    href={`tel:${c.phone}`}
                    onClick={() => void recoveryApi.recordContactEvent(token, 'CALL_CLICK')}
                    className="flex items-center justify-between rounded-xl border border-[#171717/20] bg-[#F3EBD8] px-4 py-3 text-sm hover:border-[#0868C5]"
                  >
                    <span className="font-semibold text-[#171717]">{c.contact_name}</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#164E41]">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {c.phone}
                    </span>
                  </a>
                ))}
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
