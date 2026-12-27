import { IconCoins } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { useApi } from '@/lib/data'
import { formatDate, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

/** A loan knows only its application, and the application knows the customer. */
export function LoanCustomer({ loan, text }: { loan: Bank['Loan']; text: string }) {
  const application = useApi<Bank['LoanApplication']>(`/staff/loan-applications/${loan.loan_application_id}`)
  return <CustomerLead id={application.data?.customer_id} text={text} />
}

export function StaffLoansPage() {
  const [status, setStatus] = useState<'' | Bank['LoanStatus']>('')
  return (
    <Page title="Loans" text="Money that customers borrowed.">
      <Filter value={status} onChange={setStatus} options={[{ value: '', title: 'All' }, { value: 'active', title: 'Active' }, { value: 'overdue', title: 'Overdue' }, { value: 'closed', title: 'Closed' }]} />
      <PagedList<Bank['Loan']>
        path="/staff/loans"
        filters={{ status }}
        icon={IconCoins}
        empty="There are no loans with this status."
        rowKey={(row) => row.loan_id}
        columns={[
          { title: 'Customer', cell: (row) => <LoanCustomer loan={row} text={`Loan No. ${row.loan_id}`} /> },
          { title: 'Borrowed', right: true, cell: (row) => formatMoney(row.principal, row.currency_code) },
          { title: 'Remaining debt', right: true, cell: (row) => formatMoney(row.remaining_debt, row.currency_code) },
          { title: 'Started', cell: (row) => formatDate(row.start_date) },
          { title: 'Status', cell: (row) => <Status value={row.status} /> },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/loans/${row.loan_id}`} /> },
        ]}
      />
    </Page>
  )
}
