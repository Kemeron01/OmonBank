import { IconHistory } from '@tabler/icons-react'
import { useState } from 'react'
import { DateField } from '@/components/ui/date-field'
import { Page } from '@/components/layout/page'
import { SelectField } from '@/components/ui/field'
import { Filter } from '@/components/ui/filter'
import { transactionTypes } from '@/features/accounts/transaction-look'
import { transactionColumns } from '@/features/staff/ledger/transaction-columns'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import type { Bank } from '@/types/bank'

// transactions page
export function StaffTransactionsPage() {
  const [status, setStatus] = useState<'' | Bank['TransactionStatus']>('')
  const [type, setType] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  return (
    <Page title="Transactions" text="Every movement of money in the bank.">
      <div className="grid items-start gap-4 md:grid-cols-3">
        <SelectField label="Type" value={type} onChange={setType} choices={[{ value: 'all', title: 'All types' }, ...transactionTypes]} />
        <DateField label="From" value={from} max={to || undefined} onChange={setFrom} />
        <DateField label="To" value={to} min={from || undefined} onChange={setTo} />
      </div>
      <Filter value={status} onChange={setStatus} options={[{ value: '', title: 'All' }, { value: 'completed', title: 'Completed' }, { value: 'held', title: 'On hold' }, { value: 'cancelled', title: 'Cancelled' }]} />
      <PagedList<Bank['TransactionForStaff']>
        path="/staff/transactions"
        filters={{ status, type: type === 'all' ? '' : type, from, to }}
        icon={IconHistory}
        empty="There are no transactions with these filters."
        rowKey={(row) => row.transaction_id}
        columns={transactionColumns({ title: '', right: true, cell: (row) => <OpenLink to={`/staff/transactions/${row.transaction_id}`} /> })}
      />
    </Page>
  )
}
