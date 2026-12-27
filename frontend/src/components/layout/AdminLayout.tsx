import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  ClipboardList,
  Flag,
  Layers,
  LayoutDashboard,
  LogOut,
  Package,
  Palette,
  PawPrint,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { Badge, Button } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'
import { cn } from '@/lib/utils'

const adminNav = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true, adminOnly: false },
  { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, end: false, adminOnly: false },
  { to: '/admin/users', label: 'Users', icon: Users, end: false, adminOnly: false },
  { to: '/admin/pets', label: 'Pets', icon: PawPrint, end: false, adminOnly: false },
  { to: '/admin/qr-tags', label: 'QR Tags', icon: QrCode, end: false, adminOnly: false },
  { to: '/admin/qr-inventory', label: 'QR Inventory', icon: Layers, end: false, adminOnly: false },
  { to: '/admin/retail-batches', label: 'Retail Batches', icon: Boxes, end: false, adminOnly: false },
  { to: '/admin/reports', label: 'Reports', icon: Flag, end: false, adminOnly: false },
  { to: '/admin/products', label: 'Products', icon: Package, end: false, adminOnly: false },
  { to: '/admin/tag-designs', label: 'Tag Designs', icon: Palette, end: false, adminOnly: false },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3, end: false, adminOnly: false },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ClipboardList, end: false, adminOnly: true },
]

export function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen bg-[#F3EBD8] text-[#171717]">
      <aside className="hidden w-64 flex-col border-r-2 border-[#171717] bg-[#164E41] text-[#F3EBD8] lg:flex">
        <div className="flex h-18 items-center justify-between border-b-2 border-[#171717] bg-[#171717] px-5">
          <Link to="/admin" className="inline-flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#FFD000]" aria-hidden="true" />
            <span className="font-editorial text-xl uppercase tracking-wide text-[#FFD000]">
              PAWBACK ADMIN
            </span>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Admin Navigation">
          {adminNav
            .filter((item) => !item.adminOnly || user?.role === 'ADMIN')
            .map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-full border-2 px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-all',
                    isActive
                      ? 'border-[#171717] bg-[#FFD000] text-[#171717] shadow-[2px_2px_0_0_#171717]'
                      : 'border-transparent text-[#F3EBD8]/85 hover:bg-white/10 hover:text-[#F3EBD8]',
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </NavLink>
            ))}

          <div className="mt-4 border-t-2 border-white/15 pt-4">
            <Link
              to="/dashboard"
              className="flex items-center gap-3 rounded-full px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#F3EBD8]/85 hover:bg-white/10 hover:text-[#F3EBD8]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Owner Dashboard
            </Link>
          </div>
        </nav>

        <div className="border-t-2 border-[#171717] bg-[#0F3A30] p-4">
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-white/20 bg-white/10 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user?.full_name}</p>
              <p className="truncate text-xs text-[#F3EBD8]/70">{user?.email}</p>
            </div>
            <Badge className="shrink-0">{user?.role}</Badge>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b-2 border-[#171717] bg-[#FFD000] px-4 sm:px-6 lg:hidden">
          <BrandLogo />
          <div className="flex items-center gap-2">
            <Link to="/admin/users">
              <Button variant="outline" size="sm">
                Users
              </Button>
            </Link>
            <Link to="/dashboard">
              <Button variant="primary" size="sm">
                Dashboard
              </Button>
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
