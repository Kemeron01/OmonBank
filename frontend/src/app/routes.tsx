import { Navigate, Route, Routes, useLocation } from 'react-router'
import { NotFoundPage } from '@/app/not-found-page'
import { Logo } from '@/components/brand'
import { homeOf } from '@/components/layout/menu'
import { Shell } from '@/components/layout/shell'
import { Failure } from '@/components/ui/state'
import { LoginPage } from '@/features/auth/login-page'
import { RegisterPage } from '@/features/auth/register-page'
import { AccountsPage } from '@/features/accounts/accounts-page'
import { OpenAccountPage } from '@/features/accounts/open-account-page'
import { TransactionsPage } from '@/features/accounts/transactions-page'
import { BlockCardPage } from '@/features/cards/block-card-page'
import { CardPage } from '@/features/cards/card-page'
import { CardsPage } from '@/features/cards/cards-page'
import { RequestCardPage } from '@/features/cards/request-card-page'
import { ApplyPage } from '@/features/loans/apply-page'
import { LoanPage } from '@/features/loans/loan-page'
import { LoansPage } from '@/features/loans/loans-page'
import { RepayPage } from '@/features/loans/repay-page'
import { OverviewPage } from '@/features/overview/overview-page'
import { ExchangePage } from '@/features/payments/exchange-page'
import { NewTransferPage } from '@/features/payments/new-transfer-page'
import { PaymentPage } from '@/features/payments/payment-page'
import { PaymentsPage } from '@/features/payments/payments-page'
import { ContactsPage } from '@/features/profile/contacts-page'
import { ProfilePage } from '@/features/profile/profile-page'
import { useSession } from '@/lib/auth'

export function AppRoutes() {
  const { data: session, error, refetch } = useSession()
  const location = useLocation()

  if (session === undefined) {
    return (
      <div className="grid min-h-dvh place-content-center justify-items-center gap-4">
        <Logo />
        {error ? <Failure error={error} retry={() => void refetch()} /> : <span role="status" className="text-muted">Loading…</span>}
      </div>
    )
  }

  if (session === null) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location.pathname }} />} />
      </Routes>
    )
  }

  const home = homeOf(session)
  // After sign-in go back to the page that was asked for.
  const from: unknown = location.state?.from
  const next = typeof from === 'string' && from !== '/' ? from : home

  return (
    <Routes>
      <Route path="/login" element={<Navigate to={next} replace />} />
      <Route path="/register" element={<Navigate to="/profile" replace />} />
      <Route element={<Shell session={session} />}>
        {session.kind === 'customer' ? (
          <>
            <Route index element={<OverviewPage session={session} />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/accounts/new" element={<OpenAccountPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/transfers" element={<PaymentsPage />} />
            <Route path="/transfers/new" element={<NewTransferPage />} />
            <Route path="/transfers/:id" element={<PaymentPage />} />
            <Route path="/exchange" element={<ExchangePage />} />
            <Route path="/cards" element={<CardsPage session={session} />} />
            <Route path="/cards/new" element={<RequestCardPage />} />
            <Route path="/cards/:id" element={<CardPage session={session} />} />
            <Route path="/cards/:id/block" element={<BlockCardPage session={session} />} />
            <Route path="/loans" element={<LoansPage />} />
            <Route path="/loans/new" element={<ApplyPage />} />
            <Route path="/loans/:id" element={<LoanPage />} />
            <Route path="/loans/:id/repay" element={<RepayPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/contacts" element={<ContactsPage />} />
          </>
        ) : (
          <Route index element={<Navigate to={home} replace />} />
        )}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
