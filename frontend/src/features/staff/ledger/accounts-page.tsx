import { IconWallet } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { formatAccount, formatMoney, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

// accounts page
export function StaffAccountsPage() {
  const [status, setStatus] = useState<'' | Bank['AccountStatus']>('')
  return (
    <Page title="Accounts" text="All customer accounts.">
      <Filter value={status} onChange={setStatus} options={[{ value: '', title: 'All' }, { value: 'active', title: 'Active' }, { value: 'frozen', title: 'Frozen' }, { value: 'closed', title: 'Closed' }]} />
      <PagedList<Bank['AccountForStaff']>
        path="/staff/accounts"
        filters={{ status }}
        icon={IconWallet}
        empty="There are no accounts with this status."
        rowKey={(row) => row.account_no}
        columns={[
          { title: 'Customer', cell: (row) => <CustomerLead id={row.customer_id} text={formatAccount(row.account_no)} /> },
          { title: 'Type', cell: (row) => label(row.type) },
          { title: 'Available', right: true, cell: (row) => formatMoney(row.available_balance, row.currency_code) },
          { title: 'On hold', right: true, cell: (row) => formatMoney(row.hold_balance, row.currency_code) },
          { title: 'Status', cell: (row) => <Status value={row.status} /> },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/accounts/${row.customer_id}/${row.account_no}`} /> },
        ]}
      />
    </Page>
  )
}
