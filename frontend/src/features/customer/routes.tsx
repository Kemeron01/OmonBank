import { Route, Routes } from 'react-router'
import { NotFoundPage } from '@/app/not-found-page'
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
import type { Session } from '@/lib/auth'

// customer routes
export function CustomerRoutes({ session }: { session: Session }) {
  return (
    <Routes>
      <Route index element={<OverviewPage session={session} />} />
      <Route path="accounts" element={<AccountsPage />} />
      <Route path="accounts/new" element={<OpenAccountPage />} />
      <Route path="transactions" element={<TransactionsPage />} />
      <Route path="transfers" element={<PaymentsPage />} />
      <Route path="transfers/new" element={<NewTransferPage />} />
      <Route path="transfers/:id" element={<PaymentPage />} />
      <Route path="exchange" element={<ExchangePage />} />
      <Route path="cards" element={<CardsPage session={session} />} />
      <Route path="cards/new" element={<RequestCardPage />} />
      <Route path="cards/:id" element={<CardPage session={session} />} />
      <Route path="cards/:id/block" element={<BlockCardPage session={session} />} />
      <Route path="loans" element={<LoansPage />} />
      <Route path="loans/new" element={<ApplyPage />} />
      <Route path="loans/:id" element={<LoanPage />} />
      <Route path="loans/:id/repay" element={<RepayPage />} />
      <Route path="profile" element={<ProfilePage />} />
      <Route path="profile/contacts" element={<ContactsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
