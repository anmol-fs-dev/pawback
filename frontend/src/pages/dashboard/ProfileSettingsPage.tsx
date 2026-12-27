import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { authApi } from '@/features/auth/authApi'
import { useAuth } from '@/features/auth/AuthContext'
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
      preferred_contact_method: user?.preferred_contact_method ?? 'EMAIL',
    },
  })

  useEffect(() => {
    if (user) {
      reset({
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        preferred_contact_method: user.preferred_contact_method,
      })
    }
  }, [user, reset])

  const onSubmit = async (values: ProfileUpdateFormValues) => {
    setSuccessMsg(null)
    setErrorMsg(null)
    try {
      const updated = await authApi.updateProfile(values)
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
          Keep your contact information accurate so finders and platform alerts reach you quickly.
        </p>
      </div>

      <Card className="p-6 sm:p-7">
        <div className="mb-5 flex flex-wrap gap-2">
          <Badge variant={user?.email_verified ? 'success' : 'warning'}>
            Email: {user?.email_verified ? 'Verified' : 'Unverified'}
          </Badge>
          <Badge variant={user?.phone_verified ? 'success' : 'neutral'}>
            Phone: {user?.phone_verified ? 'Verified' : 'Pending SMS provider'}
          </Badge>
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
            <Label htmlFor="prof-name">Full name</Label>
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
