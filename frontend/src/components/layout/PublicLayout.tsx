import { Link, Outlet } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { BrandLogo } from '@/components/common/BrandLogo'
import { Button } from '@/components/ui'
import { useAuth } from '@/features/auth/AuthContext'

export function PublicLayout() {
  const { isAuthenticated, user } = useAuth()

  return (
    <div className="flex min-h-screen flex-col bg-[#F3EBD8] text-[#171717]">
      <header className="sticky top-0 z-40 border-b-2 border-[#171717] bg-[#F3EBD8]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" aria-label="Pawback Home">
            <BrandLogo />
          </Link>

          <nav
            className="hidden items-center gap-6 text-xs font-extrabold uppercase tracking-[0.12em] text-[#171717] md:flex"
            aria-label="Primary Navigation"
          >
            <Link to="/how-it-works" className="hover:text-[#C91C18] transition-colors">
              How It Works
            </Link>
            <Link to="/products" className="hover:text-[#164E41] transition-colors">
              Shop Tags
            </Link>
            <Link to="/activate" className="hover:text-[#0868C5] transition-colors">
              Activate Your Tag
            </Link>
            <Link to="/faq" className="hover:text-[#FF9900] transition-colors">
              FAQ
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <Link to="/cart" aria-label="View cart">
                  <Button variant="outline" size="sm">
                    <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Cart</span>
                  </Button>
                </Link>
                {(user?.role === 'ADMIN' || user?.role === 'SUPPORT') && (
                  <Link to="/admin" className="hidden sm:inline-flex">
                    <Button variant="ghost" size="sm">
                      Admin
                    </Button>
                  </Link>
                )}
                <Link to="/dashboard">
                  <Button size="sm">Dashboard</Button>
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    Sign In
                  </Button>
                </Link>
                <Link to="/cart" aria-label="View cart" className="hidden sm:inline-flex">
                  <Button variant="outline" size="sm">
                    <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                    Cart
                  </Button>
                </Link>
                <Link to="/register">
                  <Button size="sm">Get Started</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t-2 border-[#171717] bg-[#171717] text-[#F3EBD8]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-12 lg:px-8">
          <div className="md:col-span-5">
            <BrandLogo inverted showSubtitle />
            <p className="mt-4 max-w-md font-editorial text-3xl uppercase leading-[0.98] text-[#FFD000] sm:text-4xl">
              Good pets. Big adventures. Always a way home.
            </p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#F3EBD8]/75">
              Smart QR collar tags crafted for India&apos;s favourite troublemakers. No GPS hardware,
              no SIM cards, no monthly fee — just scan, identify, and reunite.
            </p>
          </div>
          <div className="md:col-span-2">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#FFD000]">
              Explore
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm font-medium text-[#F3EBD8]/85">
              <li>
                <Link to="/how-it-works" className="hover:text-[#FFD000] transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <a href="/#why-pawback" className="hover:text-[#FFD000] transition-colors">
                  Why Pawback
                </a>
              </li>
              <li>
                <Link to="/products" className="hover:text-[#FFD000] transition-colors">
                  Shop All Tags
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-[#FFD000] transition-colors">
                  FAQs
                </Link>
              </li>
            </ul>
          </div>
          <div className="md:col-span-3">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#F3EBD8]">
              Support &amp; Policies
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm font-medium text-[#F3EBD8]/85">
              <li>
                <Link to="/activate/start" className="hover:text-[#FFD000] transition-colors">
                  Activate Your Tag
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-[#FFD000] transition-colors">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/activate" className="hover:text-[#FFD000] transition-colors">
                  Activation Help
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#FFD000] transition-colors">
                  Contact Support
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#FFD000] transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="hover:text-[#FFD000] transition-colors">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-[#FFD000] transition-colors">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-[#FFD000] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#FFD000] transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>
          <div className="md:col-span-2">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#FF9900]">
              Account
            </h4>
            <ul className="mt-4 space-y-2.5 text-sm font-medium text-[#F3EBD8]/85">
              <li>
                <Link to="/register" className="hover:text-[#FFD000] transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#FFD000] transition-colors">
                  Owner Sign In
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-[#FFD000] transition-colors">
                  Shopping Cart
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="hover:text-[#FFD000] transition-colors">
                  Reset Password
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#F3EBD8]/15 px-4 py-5 text-center text-xs font-medium text-[#F3EBD8]/60">
          © {new Date().getFullYear()} PAWBACK. Identification &amp; recovery platform — not a GPS
          tracking service.
        </div>
      </footer>
    </div>
  )
}
