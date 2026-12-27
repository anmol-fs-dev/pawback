import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Card, Label } from '@/components/ui'
import { PasswordInput } from '@/components/common/PasswordInput'
import { authApi } from '@/features/auth/authApi'
import { resetPasswordSchema, type ResetPasswordFormValues } from '@/lib/validation'
import { ApiError } from '@/types/auth'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
  })

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setServerError(null)
    if (!token) {
      setServerError('Reset token is missing from this link.')
      return
    }
    try {
      const res = await authApi.resetPassword({
        token,
        new_password: values.new_password,
        confirm_password: values.confirm_password,
      })
      setSuccessMsg(res.message)
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Unable to reset password.')
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md items-center px-4 py-12">
      <Card className="w-full p-7 sm:p-8">
        <h1 className="text-2xl font-extrabold text-[#171717]">Choose a new password</h1>
        <p className="mt-1.5 text-sm text-[#524E45]">
          Use at least 8 characters with uppercase, lowercase, and a number.
        </p>

        {!token && (
          <Alert variant="warning" className="mt-5">
            This password reset link is missing a valid token. Please request a new reset email.
          </Alert>
        )}
        {serverError && (
          <Alert variant="error" className="mt-5">
            {serverError}
          </Alert>
        )}
        {successMsg && (
          <Alert variant="success" className="mt-5">
            {successMsg}{' '}
            <Link to="/login" className="font-semibold underline">
              Sign in now
            </Link>
            .
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="reset-password">New password</Label>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              hasError={Boolean(errors.new_password)}
              {...register('new_password')}
            />
            {errors.new_password && (
              <p className="text-xs font-medium text-[#C91C18]">{errors.new_password.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm">Confirm new password</Label>
            <PasswordInput
              id="reset-confirm"
              autoComplete="new-password"
              hasError={Boolean(errors.confirm_password)}
              {...register('confirm_password')}
            />
            {errors.confirm_password && (
              <p className="text-xs font-medium text-[#C91C18]">
                {errors.confirm_password.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" isLoading={isSubmitting} disabled={!token}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  )
}
