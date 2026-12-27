import { Link, Navigate, Outlet } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthContext'
import { LoadingState } from '@/components/common/StateViews'
import { Button, Card } from '@/components/ui'
import type { UserRole } from '@/types/auth'

export function RoleRoute({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { user, isLoading, isAuthenticated } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3EBD8]">
        <LoadingState label="Checking permissions…" />
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3EBD8] p-6">
        <Card className="max-w-md p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FCE5E4] text-[#C91C18]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-[#171717]">Access restricted</h1>
          <p className="mt-2 text-sm text-[#524E45]">
            Your account ({user.role}) does not have permission to view this area.
          </p>
          <Link to="/dashboard" className="mt-6 inline-block">
            <Button variant="primary">Return to dashboard</Button>
          </Link>
        </Card>
      </div>
    )
  }

  return <Outlet />
}
