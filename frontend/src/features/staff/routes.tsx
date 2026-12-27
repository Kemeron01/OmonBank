import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { NotFoundPage } from '@/app/not-found-page'
import { Page } from '@/components/layout/page'
import { homeOf } from '@/components/layout/menu'
import { Card } from '@/components/ui/card'
import { Failure } from '@/components/ui/state'
import { DepartmentsPage } from '@/features/staff/admin/departments-page'
import { EmployeeFormPage } from '@/features/staff/admin/employee-form-page'
import { EmployeesPage } from '@/features/staff/admin/employees-page'
import { TestPaymentPage } from '@/features/staff/admin/test-payment-page'
import { ApplicationPage } from '@/features/staff/applications/application-page'
import { ApplicationsPage } from '@/features/staff/applications/applications-page'
import { CardRequestsPage } from '@/features/staff/cards/card-requests-page'
import { StaffCardPage } from '@/features/staff/cards/staff-card-page'
import { CustomerPage } from '@/features/staff/customers/customer-page'
import { CustomersPage } from '@/features/staff/customers/customers-page'
import { StaffAccountPage } from '@/features/staff/ledger/account-page'
import { StaffAccountsPage } from '@/features/staff/ledger/accounts-page'
import { StaffPaymentsPage } from '@/features/staff/ledger/payments-page'
import { StaffTransactionPage } from '@/features/staff/ledger/transaction-page'
import { StaffTransactionsPage } from '@/features/staff/ledger/transactions-page'
import { LoanApplicationPage } from '@/features/staff/loans/loan-application-page'
import { LoanApplicationsPage } from '@/features/staff/loans/loan-applications-page'
import { OverduePage } from '@/features/staff/loans/overdue-page'
import { StaffLoanPage } from '@/features/staff/loans/staff-loan-page'
import { StaffLoansPage } from '@/features/staff/loans/staff-loans-page'
import { TariffsPage } from '@/features/staff/loans/tariffs-page'
import { AlertsPage } from '@/features/staff/monitoring/alerts-page'
import { CasePage } from '@/features/staff/monitoring/case-page'
import { CasesPage } from '@/features/staff/monitoring/cases-page'
import { RulesPage } from '@/features/staff/monitoring/rules-page'
import { ManualRatePage } from '@/features/staff/treasury/manual-rate-page'
import { RatesPage } from '@/features/staff/treasury/rates-page'
import { SpreadsPage } from '@/features/staff/treasury/spreads-page'
import { ApiError } from '@/lib/api'
import type { Session } from '@/lib/auth'
import type { Bank } from '@/types/bank'

const core: Bank['Department'][] = ['core_banking', 'payments', 'monitoring']

/** Without "only" every employee may open the page. The administrator opens everything. */
function pages(session: Session): { path: string; page: ReactNode; only?: Bank['Department'][] }[] {
  return [
    { path: 'customers', page: <CustomersPage /> },
    { path: 'customers/:id', page: <CustomerPage session={session} /> },
    { path: 'onboarding', page: <ApplicationsPage key="onboarding" part="onboarding" />, only: ['onboarding'] },
    { path: 'onboarding/:id', page: <ApplicationPage key="onboarding" part="onboarding" />, only: ['onboarding'] },
    { path: 'compliance', page: <ApplicationsPage key="compliance" part="compliance" />, only: ['compliance'] },
    { path: 'compliance/:id', page: <ApplicationPage key="compliance" part="compliance" />, only: ['compliance'] },
    { path: 'accounts', page: <StaffAccountsPage />, only: ['core_banking'] },
    { path: 'accounts/:customer/:no', page: <StaffAccountPage />, only: ['core_banking'] },
    { path: 'transactions', page: <StaffTransactionsPage />, only: core },
    { path: 'transactions/:id', page: <StaffTransactionPage />, only: core },
    { path: 'payments', page: <StaffPaymentsPage />, only: ['payments'] },
    { path: 'alerts', page: <AlertsPage />, only: ['monitoring'] },
    { path: 'cases', page: <CasesPage />, only: ['monitoring'] },
    { path: 'cases/:id', page: <CasePage />, only: ['monitoring'] },
    { path: 'rules', page: <RulesPage />, only: ['monitoring'] },
    { path: 'card-requests', page: <CardRequestsPage />, only: ['cards'] },
    { path: 'cards/:id', page: <StaffCardPage />, only: ['cards'] },
    { path: 'loan-applications', page: <LoanApplicationsPage />, only: ['loans'] },
    { path: 'loan-applications/:id', page: <LoanApplicationPage />, only: ['loans'] },
    { path: 'loans', page: <StaffLoansPage />, only: ['loans'] },
    { path: 'loans/:id', page: <StaffLoanPage />, only: ['loans'] },
    { path: 'overdue', page: <OverduePage />, only: ['loans'] },
    { path: 'tariffs', page: <TariffsPage />, only: ['loans'] },
    { path: 'rates', page: <RatesPage />, only: ['treasury'] },
    { path: 'rates/new', page: <ManualRatePage />, only: ['treasury'] },
    { path: 'spreads', page: <SpreadsPage />, only: ['treasury'] },
    { path: 'employees', page: <EmployeesPage />, only: ['admin'] },
    { path: 'employees/new', page: <EmployeeFormPage key="new" />, only: ['admin'] },
    { path: 'employees/:id', page: <EmployeeFormPage key="change" />, only: ['admin'] },
    { path: 'departments', page: <DepartmentsPage />, only: ['admin'] },
    { path: 'test-payment', page: <TestPaymentPage />, only: ['admin'] },
  ]
}

export function StaffRoutes({ session }: { session: Session }) {
  const mine = session.department!
  return (
    <Routes>
      <Route index element={<Navigate to={homeOf(session)} replace />} />
      {pages(session).map(({ path, page, only }) => (
        <Route key={path} path={path} element={mine === 'admin' || !only || only.includes(mine) ? page : <NoAccess />} />
      ))}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

function NoAccess() {
  return <Page title="No access"><Card><Failure error={new ApiError(403, { message: 'This section belongs to another department.' })} /></Card></Page>
}
