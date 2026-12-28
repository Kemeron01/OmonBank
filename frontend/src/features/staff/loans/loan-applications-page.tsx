import { IconFileDescription } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { tariffText, useTariffs } from '@/features/loans/loan'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// applications page
export function LoanApplicationsPage() {
  const [status, setStatus] = useState<'' | Bank['RequestStatus']>('pending')
  const tariffs = useTariffs()
  const tariffOf = (id: string) => tariffs.data?.find((tariff) => tariff.tariff_id === id)
  return (
    <Page title="Loan applications" text="Applications that wait for a decision.">
      <Filter value={status} onChange={setStatus} options={[{ value: 'pending', title: 'Pending' }, { value: 'approved', title: 'Approved' }, { value: 'rejected', title: 'Rejected' }, { value: '', title: 'All' }]} />
      <PagedList<Bank['LoanApplication']>
        path="/staff/loan-applications"
        filters={{ status }}
        icon={IconFileDescription}
        empty="There are no applications with this status."
        rowKey={(row) => row.loan_application_id}
        columns={[
          { title: 'Customer', cell: (row) => <CustomerLead id={row.customer_id} text={`Application No. ${row.loan_application_id}`} /> },
          { title: 'Amount', right: true, cell: (row) => formatMoney(row.amount, tariffOf(row.tariff_id)?.currency_code ?? '') },
          { title: 'Tariff', cell: (row) => tariffText(tariffOf(row.tariff_id)) },
          { title: 'Sent', cell: (row) => formatDateTime(row.submitted_at) },
          { title: 'Status', cell: (row) => <Status value={row.status} /> },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/loan-applications/${row.loan_application_id}`} /> },
        ]}
      />
    </Page>
  )
}
