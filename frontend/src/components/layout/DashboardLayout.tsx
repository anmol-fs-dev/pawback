import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  HeartPulse,
  LayoutDashboard,
  LogOut,
  PawPrint,
  QrCode,
  Shield,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  UserCircle2,
} from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { Button } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/pets', label: 'My Pets', icon: PawPrint, end: false },
  { to: '/dashboard/health', label: 'Health Records', icon: HeartPulse, end: false },
  { to: '/dashboard/tags', label: 'My Pawback Tags', icon: QrCode, end: false },
  { to: '/products', label: 'Design Studio', icon: Sparkles, end: false },
  { to: '/cart', label: 'Cart', icon: ShoppingCart, end: false },
  { to: '/dashboard/orders', label: 'Tag Orders', icon: ShoppingBag, end: false },
  { to: '/dashboard/profile', label: 'Profile', icon: UserCircle2, end: false },
]

export function DashboardLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[#F3EBD8] text-[#171717]">
      <div className="flex min-h-screen">
        {/* Bold Editorial Sidebar */}
        <aside className="hidden w-64 flex-col border-r-2 border-[#171717] bg-[#FFFDF7] lg:flex">
          <div className="flex h-18 items-center border-b-2 border-[#171717] bg-[#FFD000] px-5">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>

          <nav className="flex-1 space-y-1.5 p-4" aria-label="Owner Navigation">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-full border-2 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider transition-all',
                    isActive
                      ? 'border-[#171717] bg-[#164E41] text-[#F3EBD8] shadow-[2px_2px_0_0_#171717]'
                      : 'border-transparent text-[#171717] hover:border-[#171717]/20 hover:bg-[#F3EBD8]',
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}

            {(user?.role === 'ADMIN' || user?.role === 'SUPPORT') && (
              <div className="mt-4 border-t-2 border-[#171717]/15 pt-4">
                <Link
                  to="/admin"
                  className="flex items-center gap-3 rounded-full border-2 border-[#171717] bg-[#FF9900] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#171717] shadow-[2px_2px_0_0_#171717] transition-transform hover:-translate-y-0.5"
                >
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  Admin Console
                </Link>
              </div>
            )}
          </nav>

          <div className="border-t-2 border-[#171717] bg-[#F3EBD8] p-4">
            <div className="mb-3 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] px-3.5 py-2.5">
              <p className="truncate text-sm font-extrabold text-[#171717]">{user?.full_name}</p>
              <p className="truncate text-xs text-[#524E45]">{user?.email}</p>
            </div>
            <Button variant="outline" size="sm" className="w-full" onClick={handleLogout}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b-2 border-[#171717] bg-[#FFD000] px-4 sm:px-6 lg:hidden">
            <Link to="/dashboard">
              <BrandLogo />
            </Link>
            <div className="flex items-center gap-2">
              <Link to="/dashboard/pets">
                <Button variant="outline" size="sm">
                  Pets
                </Button>
              </Link>
              <Link to="/products">
                <Button variant="outline" size="sm">
                  Tags
                </Button>
              </Link>
              <Button variant="primary" size="sm" onClick={handleLogout}>
                Exit
              </Button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
