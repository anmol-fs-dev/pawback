import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import { Button, Card } from '@/components/ui'
import { LoadingState } from '@/components/common/StateViews'
import { authApi } from '@/features/auth/authApi'
import { useAuth } from '@/features/auth/AuthContext'
import { ApiError } from '@/types/auth'

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const { user, setUser } = useAuth()
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error')
  const [message, setMessage] = useState<string>(
    token ? '' : 'Verification token is missing from this link.',
  )

  useEffect(() => {
    if (!token) return
    let active = true
    authApi
      .verifyEmail(token)
      .then((verifiedUser) => {
        if (!active) return
        if (user && user.id === verifiedUser.id) {
          setUser(verifiedUser)
        }
        setStatus('success')
        setMessage('Your email address has been verified successfully.')
      })
      .catch((err) => {
        if (!active) return
        setStatus('error')
        setMessage(err instanceof ApiError ? err.message : 'Unable to verify email.')
      })
    return () => {
      active = false
    }
  }, [token, user, setUser])

  return (
    <div className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-md items-center px-4 py-12">
      <Card className="w-full p-8 text-center">
        {status === 'loading' && <LoadingState label="Verifying your email…" />}
        {status === 'success' && (
          <>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#D9EAE3] text-[#164E41]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#171717]">Email verified</h1>
            <p className="mt-2 text-sm text-[#524E45]">{message}</p>
            <Link to={user ? '/dashboard' : '/login'} className="mt-6 inline-block">
              <Button>{user ? 'Go to Dashboard' : 'Sign In'}</Button>
            </Link>
          </>
        )}
        {status === 'error' && (
          <>
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FCE5E4] text-[#C91C18]">
              <XCircle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#171717]">Verification failed</h1>
            <p className="mt-2 text-sm text-[#524E45]">{message}</p>
            <Link to="/dashboard/profile" className="mt-6 inline-block">
              <Button variant="outline">Manage Profile</Button>
            </Link>
          </>
        )}
      </Card>
    </div>
  )
}
