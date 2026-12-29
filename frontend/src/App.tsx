import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { LoadingState } from '@/components/common/StateViews'
import { PublicLayout } from '@/components/layout/PublicLayout'
import { DashboardLayout } from '@/components/layout/DashboardLayout'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { AuthProvider } from '@/features/auth/AuthContext'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { RoleRoute } from '@/features/auth/RoleRoute'

// Keep critical unauthenticated recovery pages & landing eagerly loaded or tiny dedicated chunks
const LandingPage = lazy(() =>
  import('@/pages/public/LandingPage').then((m) => ({ default: m.LandingPage })),
)
const HowItWorksPage = lazy(() =>
  import('@/pages/public/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })),
)
const ProductsPage = lazy(() =>
  import('@/pages/public/ProductsPage').then((m) => ({ default: m.ProductsPage })),
)
const CustomizeTagPage = lazy(() =>
  import('@/pages/public/CustomizeTagPage').then((m) => ({ default: m.CustomizeTagPage })),
)
const CartPage = lazy(() =>
  import('@/pages/dashboard/CartPage').then((m) => ({ default: m.CartPage })),
)
const OrdersPage = lazy(() =>
  import('@/pages/dashboard/OrdersPage').then((m) => ({ default: m.OrdersPage })),
)
const OrderConfirmationPage = lazy(() =>
  import('@/pages/dashboard/OrderConfirmationPage').then((m) => ({
    default: m.OrderConfirmationPage,
  })),
)
const PublicPetPage = lazy(() =>
  import('@/pages/public/PublicPetPage').then((m) => ({ default: m.PublicPetPage })),
)
const ActivateHelpPage = lazy(() =>
  import('@/pages/public/ActivateHelpPage').then((m) => ({ default: m.ActivateHelpPage })),
)
const ActivateTagPage = lazy(() =>
  import('@/pages/public/ActivateTagPage').then((m) => ({ default: m.ActivateTagPage })),
)
const FoundReportPage = lazy(() =>
  import('@/pages/public/FoundReportPage').then((m) => ({ default: m.FoundReportPage })),
)
const NotFoundPage = lazy(() =>
  import('@/pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
)
const AboutPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.AboutPage })),
)
const ContactPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.ContactPage })),
)
const PrivacyPolicyPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.PrivacyPolicyPage })),
)
const TermsPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.TermsPage })),
)
const ShippingPolicyPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.ShippingPolicyPage })),
)
const RefundPolicyPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.RefundPolicyPage })),
)
const FaqPage = lazy(() =>
  import('@/pages/public/InfoPages').then((m) => ({ default: m.FaqPage })),
)

// Auth pages
const LoginPage = lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('@/pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = lazy(() =>
  import('@/pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
)
const VerifyEmailPage = lazy(() =>
  import('@/pages/auth/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })),
)

// Owner dashboard (split from public /p/:token bundle for fast mobile scans)
const DashboardHomePage = lazy(() =>
  import('@/pages/dashboard/DashboardHomePage').then((m) => ({ default: m.DashboardHomePage })),
)
const MyPetsPage = lazy(() =>
  import('@/pages/dashboard/MyPetsPage').then((m) => ({ default: m.MyPetsPage })),
)
const AddPetPage = lazy(() =>
  import('@/pages/dashboard/AddPetPage').then((m) => ({ default: m.AddPetPage })),
)
const PetDetailPage = lazy(() =>
  import('@/pages/dashboard/PetDetailPage').then((m) => ({ default: m.PetDetailPage })),
)
const PetIdentityPage = lazy(() =>
  import('@/pages/dashboard/PetIdentityPage').then((m) => ({ default: m.PetIdentityPage })),
)
const HealthDashboardPage = lazy(() =>
  import('@/pages/dashboard/HealthDashboardPage').then((m) => ({
    default: m.HealthDashboardPage,
  })),
)
const QrManagementPage = lazy(() =>
  import('@/pages/dashboard/QrManagementPage').then((m) => ({ default: m.QrManagementPage })),
)
const MyTagsPage = lazy(() =>
  import('@/pages/dashboard/MyTagsPage').then((m) => ({ default: m.MyTagsPage })),
)
const CreateQrTagWizardPage = lazy(() =>
  import('@/pages/dashboard/CreateQrTagWizardPage').then((m) => ({
    default: m.CreateQrTagWizardPage,
  })),
)
const PetRecoveryPage = lazy(() =>
  import('@/pages/dashboard/PetRecoveryPage').then((m) => ({ default: m.PetRecoveryPage })),
)
const ProfileSettingsPage = lazy(() =>
  import('@/pages/dashboard/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage })),
)

// Admin console (never downloaded by public finders or owners)
const AdminOverviewPage = lazy(() =>
  import('@/pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })),
)
const AdminOrdersPage = lazy(() =>
  import('@/pages/admin/AdminOrdersPage').then((m) => ({ default: m.AdminOrdersPage })),
)
const AdminUsersPage = lazy(() =>
  import('@/pages/admin/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage })),
)
const AdminPetsPage = lazy(() =>
  import('@/pages/admin/AdminPetsPage').then((m) => ({ default: m.AdminPetsPage })),
)
const AdminQrTagsPage = lazy(() =>
  import('@/pages/admin/AdminQrTagsPage').then((m) => ({ default: m.AdminQrTagsPage })),
)
const AdminQrInventoryPage = lazy(() =>
  import('@/pages/admin/AdminQrInventoryPage').then((m) => ({ default: m.AdminQrInventoryPage })),
)
const AdminRetailBatchesPage = lazy(() =>
  import('@/pages/admin/AdminRetailBatchesPage').then((m) => ({
    default: m.AdminRetailBatchesPage,
  })),
)
const AdminReportsPage = lazy(() =>
  import('@/pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })),
)
const AdminProductsPage = lazy(() =>
  import('@/pages/admin/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage })),
)
const AdminTagDesignsPage = lazy(() =>
  import('@/pages/admin/AdminTagDesignsPage').then((m) => ({ default: m.AdminTagDesignsPage })),
)
const AdminAnalyticsPage = lazy(() =>
  import('@/pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminAnalyticsPage })),
)
const AdminAuditLogsPage = lazy(() =>
  import('@/pages/admin/AdminAuditLogsPage').then((m) => ({ default: m.AdminAuditLogsPage })),
)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function PageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center bg-[#F3EBD8]">
      <LoadingState label="Loading page…" />
    </div>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                {/* Minimal mobile-first public pet QR ID pages (unauthenticated) */}
                <Route path="/p/:token" element={<PublicPetPage />} />
                <Route path="/p/:token/found" element={<FoundReportPage />} />

                {/* Public site & auth pages */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/products" element={<ProductsPage />} />
                  <Route path="/activate" element={<ActivateHelpPage />} />
                  <Route path="/activate/start" element={<ActivateTagPage />} />
                  <Route path="/activate/:token" element={<ActivateTagPage />} />
                  <Route path="/customize/:designId" element={<CustomizeTagPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/privacy" element={<PrivacyPolicyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
                  <Route path="/refund-policy" element={<RefundPolicyPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  <Route path="/verify-email" element={<VerifyEmailPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>

                {/* Protected owner dashboard */}
                <Route element={<ProtectedRoute />}>
                  <Route element={<PublicLayout />}>
                    <Route path="/cart" element={<CartPage />} />
                  </Route>
                  <Route path="/dashboard" element={<DashboardLayout />}>
                    <Route index element={<DashboardHomePage />} />
                    <Route path="pets" element={<MyPetsPage />} />
                    <Route path="pets/new" element={<AddPetPage />} />
                    <Route path="pets/:id" element={<PetDetailPage />} />
                    <Route path="pets/:petId/identity" element={<PetIdentityPage />} />
                    <Route path="pets/:petId/health" element={<HealthDashboardPage />} />
                    <Route path="health" element={<HealthDashboardPage />} />
                    <Route path="pets/:id/qr" element={<QrManagementPage />} />
                    <Route path="pets/:petId/qr-tags" element={<QrManagementPage />} />
                    <Route path="pets/:petId/qr-tags/create" element={<CreateQrTagWizardPage />} />
                    <Route path="pets/:id/recovery" element={<PetRecoveryPage />} />
                    <Route path="tags" element={<MyTagsPage />} />
                    <Route path="orders" element={<OrdersPage />} />
                    <Route path="orders/:orderId" element={<OrderConfirmationPage />} />
                    <Route path="profile" element={<ProfileSettingsPage />} />
                  </Route>
                </Route>

                {/* Protected admin/support console */}
                <Route element={<RoleRoute allowedRoles={['ADMIN', 'SUPPORT']} />}>
                  <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<AdminOverviewPage />} />
                    <Route path="orders" element={<AdminOrdersPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="pets" element={<AdminPetsPage />} />
                    <Route path="qr-tags" element={<AdminQrTagsPage />} />
                    <Route path="qr-inventory" element={<AdminQrInventoryPage />} />
                    <Route path="retail-batches" element={<AdminRetailBatchesPage />} />
                    <Route path="reports" element={<AdminReportsPage />} />
                    <Route path="products" element={<AdminProductsPage />} />
                    <Route path="tag-designs" element={<AdminTagDesignsPage />} />
                    <Route path="analytics" element={<AdminAnalyticsPage />} />
                    <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  </Route>
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

export default App
