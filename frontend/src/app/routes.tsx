import { Navigate, Route, Routes } from 'react-router'
import { Layout } from '@/components/layout/Layout'
import { useAuth } from '@/lib/useAuth'
import { AccountsPage } from '@/pages/AccountsPage'
import { CardsPage } from '@/pages/CardsPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { LoansPage } from '@/pages/LoansPage'
import { LoginPage } from '@/pages/LoginPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { PaymentsPage } from '@/pages/PaymentsPage'
import { ProfilePage } from '@/pages/ProfilePage'
import { RatesPage } from '@/pages/RatesPage'
import { StaffAdminPage } from '@/pages/staff/StaffAdminPage'
import { StaffCardsPage } from '@/pages/staff/StaffCardsPage'
import { StaffCoreBankingPage } from '@/pages/staff/StaffCoreBankingPage'
import { StaffCustomersPage } from '@/pages/staff/StaffCustomersPage'
import { StaffLoansPage } from '@/pages/staff/StaffLoansPage'
import { StaffMonitoringPage } from '@/pages/staff/StaffMonitoringPage'
import { StaffOnboardingPage } from '@/pages/staff/StaffOnboardingPage'
import { StaffPaymentsPage } from '@/pages/staff/StaffPaymentsPage'
import { StaffTreasuryPage } from '@/pages/staff/StaffTreasuryPage'

function Protected() {
  const { session, loading } = useAuth()
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#64748b' }}>
        Loading OmonBank...
      </div>
    )
  }
  if (!session) return <Navigate to="/login" replace />
  return <Layout />
}

export function AppRoutes() {
  const { session } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route element={<Protected />}>
        <Route index element={<DashboardPage />} />
        <Route path="/accounts" element={<AccountsPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/cards" element={<CardsPage />} />
        <Route path="/loans" element={<LoansPage />} />
        <Route path="/rates" element={<RatesPage />} />
        <Route path="/profile" element={<ProfilePage />} />

        {/* Full 8-Department Staff Portal */}
        <Route path="/staff" element={<Navigate to="/staff/onboarding" replace />} />
        <Route path="/staff/customers" element={<StaffCustomersPage />} />
        <Route path="/staff/onboarding" element={<StaffOnboardingPage />} />
        <Route path="/staff/core-banking" element={<StaffCoreBankingPage />} />
        <Route path="/staff/payments" element={<StaffPaymentsPage />} />
        <Route path="/staff/monitoring" element={<StaffMonitoringPage />} />
        <Route path="/staff/cards" element={<StaffCardsPage />} />
        <Route path="/staff/loans" element={<StaffLoansPage />} />
        <Route path="/staff/treasury" element={<StaffTreasuryPage />} />
        <Route path="/staff/admin" element={<StaffAdminPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
