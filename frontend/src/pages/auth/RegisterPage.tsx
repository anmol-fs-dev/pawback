import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Card, Input, Label } from '@/components/ui'
import { PasswordInput } from '@/components/common/PasswordInput'
import { useAuth } from '@/features/auth/AuthContext'
import { registerSchema, type RegisterFormValues } from '@/lib/validation'
import { ApiError } from '@/types/auth'

export function RegisterPage() {
  const { register: registerAccount } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState<string | null>(null)
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      password: '',
      confirm_password: '',
      accepted_terms: false,
    },
  })

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null)
    try {
      await registerAccount(values)
      navigate(from || '/dashboard', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.details.length > 0) {
          err.details.forEach((detail) => {
            const key = detail.field as keyof RegisterFormValues
            if (key in values) {
              setError(key, { type: 'server', message: detail.message })
            }
          })
        }
        setServerError(err.message)
      } else {
        setServerError('Unable to create your account. Please try again.')
      }
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-lg items-center px-4 py-12">
      <Card className="w-full p-7 sm:p-8">
        <h1 className="text-2xl font-extrabold text-[#171717]">Create your owner account</h1>
        <p className="mt-1.5 text-sm text-[#524E45]">
          Set up your account to register pets and generate secure QR recovery tags.
        </p>

        {serverError && (
          <Alert variant="error" className="mt-5">
            {serverError}
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="reg-name">Full name</Label>
            <Input
              id="reg-name"
              autoComplete="name"
              placeholder="Aarav Nair"
              hasError={Boolean(errors.full_name)}
              {...register('full_name')}
            />
            {errors.full_name && (
              <p className="text-xs font-medium text-[#C91C18]">{errors.full_name.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-email">Email address</Label>
              <Input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                hasError={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs font-medium text-[#C91C18]">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-phone">Mobile number</Label>
              <Input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                hasError={Boolean(errors.phone)}
                {...register('phone')}
              />
              {errors.phone && (
                <p className="text-xs font-medium text-[#C91C18]">{errors.phone.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Password</Label>
              <PasswordInput
                id="reg-password"
                autoComplete="new-password"
                placeholder="Min 8 chars, A-z & 0-9"
                hasError={Boolean(errors.password)}
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs font-medium text-[#C91C18]">{errors.password.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-confirm">Confirm password</Label>
              <PasswordInput
                id="reg-confirm"
                autoComplete="new-password"
                placeholder="Re-enter password"
                hasError={Boolean(errors.confirm_password)}
                {...register('confirm_password')}
              />
              {errors.confirm_password && (
                <p className="text-xs font-medium text-[#C91C18]">
                  {errors.confirm_password.message}
                </p>
              )}
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-start gap-2.5 text-sm text-[#524E45] cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-[#171717/40] accent-[#164E41]"
                {...register('accepted_terms')}
              />
              <span>
                I accept the{' '}
                <Link
                  to="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#164E41] underline"
                >
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link
                  to="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#164E41] underline"
                >
                  Privacy Policy
                </Link>
                , and understand that Pawback is a pet identification platform (not a GPS tracker).
              </span>
            </label>
            {errors.accepted_terms && (
              <p className="mt-1.5 text-xs font-medium text-[#C91C18]">
                {errors.accepted_terms.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full mt-2" isLoading={isSubmitting}>
            Create Account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-[#524E45]">
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-[#164E41] hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  )
}
