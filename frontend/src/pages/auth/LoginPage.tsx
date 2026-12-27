import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { OrganicBlob, StickerLabel } from '@/components/common/EditorialGraphics'
import { Alert, Button, Card, Input, Label } from '@/components/ui'
import { PasswordInput } from '@/components/common/PasswordInput'
import { useAuth } from '@/features/auth/AuthContext'
import { loginSchema, type LoginFormValues } from '@/lib/validation'
import { ApiError } from '@/types/auth'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState<string | null>(null)

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    try {
      const user = await login(values)
      if (from) {
        navigate(from, { replace: true })
      } else if (user.role === 'ADMIN' || user.role === 'SUPPORT') {
        navigate('/admin', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message)
      } else {
        setServerError('Unable to sign in. Please try again.')
      }
    }
  }

  return (
    <div className="relative overflow-hidden bg-[#F3EBD8] px-4 py-12 sm:py-16">
      <OrganicBlob
        fill="#FFD000"
        variant="a"
        className="absolute -left-24 -top-24 h-80 w-80 opacity-85"
      />
      <OrganicBlob
        fill="#0868C5"
        variant="c"
        className="absolute -bottom-24 -right-24 h-72 w-72 opacity-80"
      />

      <div className="relative z-10 mx-auto grid max-w-4xl items-center gap-8 md:grid-cols-12">
        <div className="hidden md:col-span-5 md:block">
          <div className="overflow-hidden rounded-[2.5rem] border-[3px] border-[#171717] bg-[#FFD000] shadow-editorial-lg -rotate-2">
            <img
              src="/images/editorial/persian-cat.jpg"
              alt="Fluffy Persian cat wearing a tangerine collar"
              className="aspect-[3/4] w-full object-cover"
            />
          </div>
        </div>

        <Card className="w-full p-7 shadow-editorial-lg sm:p-9 md:col-span-7">
          <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-1">
            Owner Sign In
          </StickerLabel>
          <h1 className="mt-4 font-editorial text-4xl uppercase leading-none text-[#171717]">
            Welcome Back!
          </h1>
          <p className="mt-2 text-sm font-medium text-[#524E45]">
            Sign in to manage your pets, QR tags, and recovery activity.
          </p>

          {serverError && (
            <Alert variant="error" className="mt-5">
              {serverError}
            </Alert>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email address</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                hasError={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email && (
                <p className="text-xs font-bold text-[#C91C18]">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-extrabold uppercase tracking-wider text-[#0868C5] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                placeholder="Enter your password"
                hasError={Boolean(errors.password)}
                {...register('password')}
              />
              {errors.password && (
                <p className="text-xs font-bold text-[#C91C18]">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" size="lg" className="mt-2 w-full" isLoading={isSubmitting}>
              Sign In
            </Button>
          </form>

          <p className="mt-6 text-center text-sm font-medium text-[#524E45]">
            New to Pawback?{' '}
            <Link
              to="/register"
              state={location.state}
              className="font-extrabold uppercase tracking-wider text-[#164E41] hover:underline"
            >
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
