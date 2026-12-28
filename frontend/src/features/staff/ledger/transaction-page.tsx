import { IconFileDescription, IconNotebook } from '@tabler/icons-react'
import { useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Card, Columns, Facts } from '@/components/ui/card'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Table } from '@/components/ui/table'
import { entriesWithCurrency } from '@/features/staff/ledger/entries'
import { transactionLook } from '@/features/accounts/transaction-look'
import { useApi } from '@/lib/data'
import { formatAccount, formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// transaction page
export function StaffTransactionPage() {
  const { id } = useParams()
  const transaction = useApi<Bank['TransactionForStaff']>(`/staff/transactions/${id}`)
  return <Page title="Transaction" text={`No. ${id}, double-entry records of one operation.`} back="/staff/transactions"><Loaded query={transaction} lines={5}>{(data) => <Ledger data={data} />}</Loaded></Page>
}

// ledger entries
function Ledger({ data }: { data: Bank['TransactionForStaff'] }) {
  const entries = entriesWithCurrency(data)
  return (
    <Columns
      side={
        <>
          <Card title="Transaction" icon={IconFileDescription}>
            <Facts
              rows={[
                ['Type', transactionLook(data.type).text],
                ['Description', data.description || '—'],
                ['Amount', formatMoney(data.amount, data.currency_code)],
                ['Status', <Status key="status" value={data.status} />],
                ['Created', formatDateTime(data.created_at)],
                ...(data.payment_id ? [['Payment', `No. ${data.payment_id}`] as [string, string]] : []),
                ...(data.card_id ? [['Card', `No. ${data.card_id}`] as [string, string]] : []),
              ]}
            />
          </Card>
          {entries.length > 0 && <Note kind="success" title="The entries are balanced">Debit and credit are equal in every currency.</Note>}
        </>
      }
    >
      <Card title="Ledger entries" icon={IconNotebook}>
        {entries.length === 0 ? <p className="text-muted">There are no entries: the money has not moved.</p> : (
          <Table
            rows={entries}
            rowKey={(row) => row.entry_no}
            columns={[
              { title: 'Account', cell: (row) => <span className="text-[15px] font-semibold text-ink tabular-nums"><span className="mr-4 inline-block w-3 font-medium text-muted">{row.entry_no}</span>{formatAccount(row.account_no)}</span> },
              { title: 'Debit', right: true, cell: (row) => (row.side === 'debit' ? formatMoney(row.amount, row.currency) : null) },
              { title: 'Credit', right: true, cell: (row) => (row.side === 'credit' ? formatMoney(row.amount, row.currency) : null) },
            ]}
          />
        )}
      </Card>
    </Columns>
  )
}
