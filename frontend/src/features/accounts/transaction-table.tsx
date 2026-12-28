import { Status } from '@/components/ui/status'
import { Lead, Table } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { transactionLook } from '@/features/accounts/transaction-look'
import { useApi } from '@/lib/data'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// transaction table
export function TransactionTable({ rows }: { rows: Bank['Transaction'][] }) {
  const cards = useApi<Bank['Card'][]>(rows.some((row) => row.card_id) ? '/me/cards' : null)
  return (
    <Table
      rows={rows}
      rowKey={(row) => row.transaction_id}
      columns={[
        {
          title: 'Description',
          cell: (row) => {
            const { icon, tone, text } = transactionLook(row.type, row.direction)
            const card = row.card_id && cards.data?.find((item) => item.card_id === row.card_id)
            return <Lead icon={<Tile icon={icon} tone={tone} round />} title={row.description || text} text={card ? `Card •• ${card.masked_number.slice(-4)}` : text} />
          },
        },
        { title: 'Date', cell: (row) => formatDateTime(row.created_at) },
        { title: 'Status', cell: (row) => <Status value={row.status} /> },
        {
          title: 'Amount',
          right: true,
          cell: (row) => {
            const moved = row.status !== 'cancelled' && row.status !== 'failed'
            return (
              <span className={cn(!moved ? 'text-muted line-through' : row.direction === 'in' && 'text-green')}>
                {row.direction === 'in' ? '+' : '−'}{formatMoney(row.amount, row.currency_code)}
              </span>
            )
          },
        },
      ]}
    />
  )
}
