import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Button, Card, Input, Label } from '@/components/ui'
import { authApi } from '@/features/auth/authApi'
import { forgotPasswordSchema, type ForgotPasswordFormValues } from '@/lib/validation'
import { ApiError } from '@/types/auth'

export function ForgotPasswordPage() {
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
  })

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setServerError(null)
    setSubmittedMsg(null)
    try {
      const res = await authApi.forgotPassword(values.email)
      setSubmittedMsg(res.message)
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Unable to process request.')
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md items-center px-4 py-12">
      <Card className="w-full p-7 sm:p-8">
        <h1 className="text-2xl font-extrabold text-[#171717]">Reset your password</h1>
        <p className="mt-1.5 text-sm text-[#524E45]">
          Enter your registered email address and we’ll send a reset link if an account exists.
        </p>

        {serverError && (
          <Alert variant="error" className="mt-5">
            {serverError}
          </Alert>
        )}
        {submittedMsg && (
          <Alert variant="success" className="mt-5">
            {submittedMsg}
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="forgot-email">Email address</Label>
            <Input
              id="forgot-email"
              type="email"
              placeholder="you@example.com"
              hasError={Boolean(errors.email)}
              {...register('email')}
            />
            {errors.email && (
              <p className="text-xs font-medium text-[#C91C18]">{errors.email.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Send Reset Link
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-[#524E45]">
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-[#164E41] hover:underline">
            Back to Sign In
          </Link>
        </p>
      </Card>
    </div>
  )
}
