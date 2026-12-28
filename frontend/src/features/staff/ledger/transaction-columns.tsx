import { Status } from '@/components/ui/status'
import type { Column } from '@/components/ui/table'
import { TransactionLead } from '@/features/staff/ledger/transaction-lead'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

type Row = Bank['TransactionForStaff']

// linked record
const linkedTo = (row: Row) => (row.payment_id ? `Payment No. ${row.payment_id}` : row.card_id ? `Card No. ${row.card_id}` : '—')

// transaction columns
export function transactionColumns(last: Column<Row>): Column<Row>[] {
  return [
    { title: 'Transaction', cell: (row) => <TransactionLead row={row} /> },
    { title: 'Linked to', cell: linkedTo },
    { title: 'Date', cell: (row) => formatDateTime(row.created_at) },
    { title: 'Status', cell: (row) => <Status value={row.status} /> },
    { title: 'Amount', right: true, cell: (row) => formatMoney(row.amount, row.currency_code) },
    last,
  ]
}
