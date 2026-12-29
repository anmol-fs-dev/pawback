import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { authApi } from '@/features/auth/authApi'
import { useAuth } from '@/features/auth/AuthContext'
import {
  EMERGENCY_CONTACT_METHOD_OPTIONS,
  LANGUAGE_OPTIONS,
} from '@/features/pets/petProfileOptions'
import { profileUpdateSchema, type ProfileUpdateFormValues } from '@/lib/validation'
import { ApiError } from '@/types/auth'

export function ProfileSettingsPage() {
  const { user, setUser, logout } = useAuth()
  const navigate = useNavigate()
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileUpdateFormValues>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      full_name: user?.full_name ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      city: user?.city ?? '',
      state: user?.state ?? '',
      preferred_language: user?.preferred_language ?? 'en',
      preferred_contact_method: user?.preferred_contact_method ?? 'EMAIL',
      notify_health_reminders: user?.notify_health_reminders ?? true,
      notify_recovery_alerts: user?.notify_recovery_alerts ?? true,
      marketing_opt_in: user?.marketing_opt_in ?? false,
      emergency_contact_method: user?.emergency_contact_method ?? '',
    },
  })

  useEffect(() => {
    if (user) {
      reset({
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        city: user.city ?? '',
        state: user.state ?? '',
        preferred_language: user.preferred_language ?? 'en',
        preferred_contact_method: user.preferred_contact_method,
        notify_health_reminders: user.notify_health_reminders ?? true,
        notify_recovery_alerts: user.notify_recovery_alerts ?? true,
        marketing_opt_in: user.marketing_opt_in ?? false,
        emergency_contact_method: user.emergency_contact_method ?? '',
      })
    }
  }, [user, reset])

  const onSubmit = async (values: ProfileUpdateFormValues) => {
    setSuccessMsg(null)
    setErrorMsg(null)
    try {
      const updated = await authApi.updateProfile({
        full_name: values.full_name,
        email: values.email,
        phone: values.phone,
        city: values.city?.trim() || null,
        state: values.state?.trim() || null,
        preferred_language: values.preferred_language,
        preferred_contact_method: values.preferred_contact_method,
        notify_health_reminders: values.notify_health_reminders,
        notify_recovery_alerts: values.notify_recovery_alerts,
        marketing_opt_in: values.marketing_opt_in,
        emergency_contact_method: values.emergency_contact_method || null,
      })
      setUser(updated)
      setSuccessMsg(
        'Profile updated. Changing your email or phone resets verification for that contact detail.',
      )
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update profile.')
    }
  }

  const handleDeleteAccount = async () => {
    setDeleting(true)
    setErrorMsg(null)
    try {
      await authApi.deleteAccount()
      await logout()
      navigate('/', { replace: true })
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to delete account.')
      setDeleting(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#171717]">Profile Settings</h1>
        <p className="mt-1 text-sm text-[#524E45]">
          Keep your contact, location, language, and notification preferences up to date.
        </p>
      </div>

      <Card className="p-6 sm:p-7">
        <div className="mb-5 flex flex-wrap gap-2">
          <Badge variant={user?.email_verified ? 'success' : 'warning'}>
            Email: {user?.email_verified ? 'Verified' : 'Unverified'}
          </Badge>
          <Badge variant={user?.phone_verified ? 'success' : 'neutral'}>
            Mobile: {user?.phone_verified ? 'Verified' : 'Pending SMS provider'}
          </Badge>
          <Badge variant="default">Registered pets: {user?.pet_count ?? 0}</Badge>
        </div>

        {successMsg && (
          <Alert variant="success" className="mb-4">
            {successMsg}
          </Alert>
        )}
        {errorMsg && (
          <Alert variant="error" className="mb-4">
            {errorMsg}
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="prof-name">Preferred / full name</Label>
            <Input
              id="prof-name"
              hasError={Boolean(errors.full_name)}
              {...register('full_name')}
            />
            {errors.full_name && (
              <p className="text-xs font-medium text-[#C91C18]">{errors.full_name.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prof-email">Email address</Label>
              <Input
                id="prof-email"
                type="email"
                hasError={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs font-medium text-[#C91C18]">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-phone">Mobile number</Label>
              <Input
                id="prof-phone"
                type="tel"
                hasError={Boolean(errors.phone)}
                {...register('phone')}
              />
              {errors.phone && (
                <p className="text-xs font-medium text-[#C91C18]">{errors.phone.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-city">City (for local vet discovery)</Label>
              <Input id="prof-city" placeholder="e.g. Indore" {...register('city')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-state">State</Label>
              <Input id="prof-state" placeholder="e.g. Madhya Pradesh" {...register('state')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-lang">Preferred language</Label>
              <select
                id="prof-lang"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                {...register('preferred_language')}
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-contact">Preferred communication method</Label>
              <select
                id="prof-contact"
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
                {...register('preferred_contact_method')}
              >
                <option value="EMAIL">Email</option>
                <option value="PHONE">Phone call</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prof-emerg-method">
              Preferred emergency contact method (separate from emergency contacts)
            </Label>
            <select
              id="prof-emerg-method"
              className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3.5 text-sm text-[#171717]"
              {...register('emergency_contact_method')}
            >
              <option value="">Not specified</option>
              {EMERGENCY_CONTACT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5 rounded-xl border border-[#171717]/15 bg-[#F3EBD8]/60 p-4 text-sm">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#164E41]">
              Service Notification Preferences
            </p>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-[#164E41]"
                {...register('notify_health_reminders')}
              />
              Health, vaccination, and deworming reminders
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-[#164E41]"
                {...register('notify_recovery_alerts')}
              />
              QR scan and lost-pet recovery alerts
            </label>
          </div>

          <div className="space-y-2 rounded-xl border border-[#171717]/15 bg-[#FFFDF7] p-4 text-sm">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#524E45]">
              Marketing Communications Consent (Separate)
            </p>
            <label className="flex items-center gap-2.5 text-[#524E45] cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-[#164E41]"
                {...register('marketing_opt_in')}
              />
              I agree to receive optional Pawback product updates, tips, and offers.
            </label>
          </div>

          <div className="pt-2">
            <Button type="submit" isLoading={isSubmitting} disabled={!isDirty}>
              Save Changes
            </Button>
          </div>
        </form>
      </Card>

      <Card className="border-[#C91C18]/25 p-6">
        <h2 className="text-base font-bold text-[#C91C18]">Delete Account</h2>
        <p className="mt-1.5 text-sm text-[#524E45]">
          Permanently deactivate your account and anonymize your personal contact details in line
          with India’s DPDP principles.
        </p>
        {!confirmDelete ? (
          <Button
            variant="outline"
            size="sm"
            className="mt-4 border-[#C91C18]/40 text-[#C91C18] hover:bg-[#FCE5E4]"
            onClick={() => setConfirmDelete(true)}
          >
            Request account deletion
          </Button>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="danger" size="sm" isLoading={deleting} onClick={handleDeleteAccount}>
              Confirm permanent deletion
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
