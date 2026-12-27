import { IconArrowUpRight, IconSend2, IconWorld } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { Lead } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { useApi } from '@/lib/data'
import { formatAccount, formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

export function StaffPaymentsPage() {
  const [status, setStatus] = useState<'' | Bank['TransactionStatus']>('')
  return (
    <Page title="Payments" text="Transfers that customers sent.">
      <Filter value={status} onChange={setStatus} options={[{ value: '', title: 'All' }, { value: 'completed', title: 'Completed' }, { value: 'held', title: 'On hold' }, { value: 'pending', title: 'Pending' }, { value: 'cancelled', title: 'Cancelled' }]} />
      <PagedList<Bank['Payment']>
        path="/staff/payments"
        filters={{ status }}
        icon={IconSend2}
        empty="There are no payments with this status."
        rowKey={(row) => row.payment_id}
        columns={[
          { title: 'Payment', cell: (row) => <Lead icon={<Tile icon={row.type === 'outer' ? IconWorld : IconArrowUpRight} tone={row.type === 'outer' ? 'blue' : 'violet'} />} title={row.purpose || row.bank_name || 'Transfer'} text={`${row.bank_name ?? 'Inside OmonBank'} • No. ${row.payment_id}`} /> },
          { title: 'From and to', cell: (row) => <span className="block tabular-nums"><span className="block">{formatAccount(row.from_account_no)}</span><span className="block text-muted">{formatAccount(row.to_account_no)}</span></span> },
          { title: 'Date', cell: (row) => formatDateTime(row.created_at) },
          { title: 'Status', cell: (row) => <Status value={row.status} /> },
          { title: 'Amount', right: true, cell: (row) => <PaymentAmount payment={row} /> },
          { title: '', right: true, cell: (row) => row.transaction_id && <OpenLink to={`/staff/transactions/${row.transaction_id}`} /> },
        ]}
      />
    </Page>
  )
}

/** A payment has no currency in the API, but its transaction has. */
function PaymentAmount({ payment }: { payment: Bank['Payment'] }) {
  const transaction = useApi<Bank['TransactionForStaff']>(payment.transaction_id && `/staff/transactions/${payment.transaction_id}`)
  return <>{formatMoney(payment.amount, transaction.data?.currency_code ?? '')}</>
}
