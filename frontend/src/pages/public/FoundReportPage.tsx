import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, MapPin, ShieldAlert, X } from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { Alert, Button, Card, Input, Label } from '@/components/ui'
import { qrApi } from '@/features/qr/qrApi'
import { recoveryApi } from '@/features/recovery/recoveryApi'
import { ApiError } from '@/types/auth'
import type { FoundReportPublicReceipt } from '@/types/recovery'

export function FoundReportPage() {
  const { token = '' } = useParams<{ token: string }>()

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-pet', token],
    queryFn: () => qrApi.lookupPublic(token),
    enabled: Boolean(token),
  })

  const [finderName, setFinderName] = useState('')
  const [finderPhone, setFinderPhone] = useState('')
  const [finderEmail, setFinderEmail] = useState('')
  const [message, setMessage] = useState('')
  const [locationDesc, setLocationDesc] = useState('')
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [locationConsent, setLocationConsent] = useState(false)
  const [contactConsent, setContactConsent] = useState(true)
  const [locLoading, setLocLoading] = useState(false)
  const [locError, setLocError] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<FoundReportPublicReceipt | null>(null)

  const handleRequestLocation = () => {
    setLocError(null)
    if (!navigator.geolocation) {
      setLocError('Geolocation is not supported on this browser.')
      return
    }
    setLocLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
        setLocationConsent(true)
        setLocLoading(false)
      },
      (err) => {
        setLocError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was declined. You can still describe the location manually below.'
            : 'Unable to fetch your current location. Please enter a description instead.',
        )
        setLocLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (finderName.trim().length < 2) {
      setErrorMsg('Please enter your name.')
      return
    }
    if (finderPhone.trim().length < 8) {
      setErrorMsg('Please enter a valid mobile number so the owner can reach you.')
      return
    }
    if (message.trim().length < 5) {
      setErrorMsg('Please include a brief note about where or how you found the pet.')
      return
    }
    if (!contactConsent) {
      setErrorMsg('Please consent to being contacted about this found-pet report.')
      return
    }

    setSubmitting(true)
    try {
      const res = await recoveryApi.submitFoundReport(token, {
        finder_name: finderName.trim(),
        finder_phone: finderPhone.trim(),
        finder_email: finderEmail.trim() || null,
        message: message.trim(),
        location_description: locationDesc.trim() || null,
        latitude: locationConsent && coords ? coords.lat : null,
        longitude: locationConsent && coords ? coords.lng : null,
        location_consent: Boolean(locationConsent && coords),
        contact_consent: contactConsent,
      })
      setReceipt(res)
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to submit found-pet report.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F3EBD8] text-[#171717]">
      <header className="border-b border-[#171717/20] bg-white px-4 py-3">
        <div className="mx-auto flex max-w-lg items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <span className="text-[11px] font-medium text-[#524E45]">Found Pet Report</span>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-6 sm:py-8">
        <Link
          to={`/p/${token}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#524E45] hover:text-[#164E41]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Pet ID
        </Link>

        {isLoading && <LoadingState label="Loading pet details…" />}
        {isError && (
          <ErrorState
            message="Could not verify this QR tag. Please try again."
            onRetry={() => refetch()}
          />
        )}

        {data && data.state !== 'OK' && (
          <Card className="mt-4 p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF0CC] text-[#FF9900]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-extrabold text-[#171717]">Tag Unavailable</h1>
            <p className="mt-2 text-sm text-[#524E45]">{data.message}</p>
          </Card>
        )}

        {receipt && data?.pet && (
          <Card className="mt-4 p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#D9EAE3] text-[#164E41]">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#171717]">Report Submitted</h1>
            <p className="mt-2 text-sm text-[#524E45]">{receipt.message}</p>
            <p className="mt-3 text-xs text-[#524E45]">
              No account needed. Your contact details are shared strictly with {data.pet.name}’s
              owner and authorized platform support.
            </p>
            <Link to={`/p/${token}`} className="mt-6 inline-block">
              <Button variant="outline">Back to {data.pet.name}’s ID</Button>
            </Link>
          </Card>
        )}

        {!receipt && data?.state === 'OK' && data.pet && (
          <Card className="mt-4 p-6">
            <h1 className="text-2xl font-extrabold text-[#171717]">
              I Found {data.pet.name}
            </h1>
            <p className="mt-1 text-sm text-[#524E45]">
              No account required. Your message goes privately to {data.pet.name}’s owner.
            </p>

            {errorMsg && (
              <Alert variant="error" className="mt-4">
                {errorMsg}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="fr-name">Your name *</Label>
                <Input
                  id="fr-name"
                  placeholder="Your full name"
                  value={finderName}
                  onChange={(e) => setFinderName(e.target.value)}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="fr-phone">Mobile number *</Label>
                  <Input
                    id="fr-phone"
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={finderPhone}
                    onChange={(e) => setFinderPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fr-email">Email (optional)</Label>
                  <Input
                    id="fr-email"
                    type="email"
                    placeholder="you@example.com"
                    value={finderEmail}
                    onChange={(e) => setFinderEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fr-message">Message for the owner *</Label>
                <textarea
                  id="fr-message"
                  rows={3}
                  className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2.5 text-sm text-[#171717]"
                  placeholder={`Tell the owner how ${data.pet.name} is doing and when/where you can hand over safely.`}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="fr-location">Approximate location description</Label>
                <Input
                  id="fr-location"
                  placeholder="e.g. Near Indiranagar Metro Gate 2"
                  value={locationDesc}
                  onChange={(e) => setLocationDesc(e.target.value)}
                />
              </div>

              {/* Explicit Opt-In Geolocation (PRD §7.20) */}
              <div className="rounded-xl border border-[#171717/20] bg-[#F3EBD8] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#171717]">
                      Share current GPS location (optional)
                    </p>
                    <p className="text-xs text-[#524E45]">
                      One-time snapshot only after you click below — never tracked continuously.
                    </p>
                  </div>
                  {!coords ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={locLoading}
                      onClick={handleRequestLocation}
                    >
                      <MapPin className="h-4 w-4" aria-hidden="true" />
                      Share Location
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setCoords(null)
                        setLocationConsent(false)
                      }}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Remove
                    </Button>
                  )}
                </div>

                {locError && <p className="text-xs font-medium text-[#C91C18]">{locError}</p>}
                {coords && (
                  <label className="flex items-start gap-2 text-xs text-[#164E41] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={locationConsent}
                      onChange={(e) => setLocationConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-[#164E41]"
                    />
                    <span>
                      I consent to sharing my one-time location ({coords.lat}, {coords.lng}) with{' '}
                      {data.pet.name}’s owner.
                    </span>
                  </label>
                )}
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#524E45] cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactConsent}
                  onChange={(e) => setContactConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#164E41]"
                />
                <span>
                  I consent to sharing my phone number and message so {data.pet.name}’s owner can
                  contact me about reuniting their pet.
                </span>
              </label>

              <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                Send Found-Pet Report
              </Button>
            </form>
          </Card>
        )}
      </main>
    </div>
  )
}
